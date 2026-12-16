/**
 * DB bindings for multi-voice casting: the cast table (character_voices),
 * speaker statistics from annotated transcripts, and the per-episode chunk
 * plan used by the narration queue.
 */

import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { characterVoices, episodes } from "../../../shared/schema";
import { chunkText } from "@/lib/pipeline/chunk";
import { parseSpeakerTranscript } from "@/lib/pipeline/claude";
import {
  NARRATOR_NAME,
  analyzeSpeakers,
  planCastChunks,
  speakerPlanIsFaithful,
  type AgeBand,
  type CastMember,
  type CastRole,
  type SpeakerStats,
} from "@/lib/pipeline/cast";
import { chunkCharsFor, planChunks, type PlannedChunk } from "@/lib/pipeline/narration-queue";
import type { TTSProvider } from "@/lib/pipeline/tts";
import type { VoiceGender } from "@/lib/voice-catalogue";

export const GUIDE_NAME = "Guide";

export interface CastRow extends CastMember {
  id: number;
}

const asRole = (r: string): CastRole => (r === "narrator" || r === "guide" ? r : "character");
const asGender = (g: string | null): VoiceGender | null => (g === "F" || g === "M" || g === "N" ? g : null);
const asAge = (a: string | null): AgeBand | null =>
  a === "child" || a === "young" || a === "adult" || a === "senior" ? a : null;

const STRATA_KEYS = new Set(["adam", "rachel", "bella"]);

/**
 * Cast voices set before catalogue refs existed are raw ElevenLabs voice ids.
 * Prefix them so they keep rendering on ElevenLabs instead of being guessed by
 * whichever provider happens to be primary.
 */
export function normalizeCastVoice(ref: string | null | undefined): string | null {
  if (!ref) return null;
  if (ref.includes(":") || STRATA_KEYS.has(ref)) return ref;
  return `elevenlabs:${ref}`;
}

export async function loadCast(bookId: number): Promise<CastRow[]> {
  const rows = await db.select().from(characterVoices).where(eq(characterVoices.bookId, bookId)).orderBy(asc(characterVoices.id));
  return rows.map((r) => ({
    id: r.id,
    name: r.characterName,
    role: r.isNarrator ? "narrator" : asRole(r.role),
    gender: asGender(r.gender),
    ageBand: asAge(r.ageBand),
    traits: r.traits,
    linesCount: r.linesCount,
    voiceRef: r.voiceId,
    locked: r.locked,
  }));
}

/** Per-speaker usage across the book's annotated episodes. */
export async function speakerStatsForBook(bookId: number): Promise<SpeakerStats[]> {
  const eps = await db
    .select({ id: episodes.id, speakerTranscript: episodes.speakerTranscript })
    .from(episodes)
    .where(and(eq(episodes.bookId, bookId), isNotNull(episodes.speakerTranscript)));
  return analyzeSpeakers(
    eps.map((e) => ({ episodeId: e.id, segments: parseSpeakerTranscript(e.speakerTranscript ?? "") }))
  );
}

/** Make sure narrator + guide rows exist and every speaker seen in the text has a row. */
export async function ensureCastRows(bookId: number, stats: SpeakerStats[]): Promise<void> {
  const existing = new Set((await loadCast(bookId)).map((m) => m.name.toLowerCase()));
  const toInsert: (typeof characterVoices.$inferInsert)[] = [];
  if (!existing.has(NARRATOR_NAME.toLowerCase())) {
    toInsert.push({ bookId, characterName: NARRATOR_NAME, isNarrator: true, role: "narrator" });
  }
  if (!existing.has(GUIDE_NAME.toLowerCase())) {
    toInsert.push({ bookId, characterName: GUIDE_NAME, isNarrator: false, role: "guide" });
  }
  for (const s of stats) {
    if (!existing.has(s.name.toLowerCase())) toInsert.push({ bookId, characterName: s.name, role: "character" });
  }
  if (toInsert.length) await db.insert(characterVoices).values(toInsert).onConflictDoNothing();
}

export async function persistCast(bookId: number, cast: CastRow[], stats: SpeakerStats[]): Promise<void> {
  const lines = new Map(stats.map((s) => [s.name, s.lines]));
  await db.transaction(async (tx) => {
    for (const m of cast) {
      await tx
        .update(characterVoices)
        .set({
          voiceId: m.voiceRef,
          linesCount: lines.get(m.name) ?? m.linesCount,
          updatedAt: new Date(),
        })
        .where(and(eq(characterVoices.id, m.id), eq(characterVoices.bookId, bookId), eq(characterVoices.locked, false)));
    }
  });
}

/**
 * The chunk plan for one episode, or undefined to use the plain single-voice
 * plan. A plan is built when the episode has a FAITHFUL speaker annotation and
 * a cast with voices, and/or the book has a guide voice for the commentary.
 * Unattributed or unknown speakers fall back to the narrator — never guessed.
 */
export async function buildEpisodePlan(args: {
  bookId: number;
  episodeId: number;
  transcript: string;
  commentary: string;
  bookVoice: string;
  primary: TTSProvider;
}): Promise<PlannedChunk[] | undefined> {
  const [row] = await db
    .select({ speakerTranscript: episodes.speakerTranscript })
    .from(episodes)
    .where(eq(episodes.id, args.episodeId))
    .limit(1);

  const cast = await loadCast(args.bookId);
  const voiceOf = (name: string) => normalizeCastVoice(cast.find((m) => m.name.toLowerCase() === name.toLowerCase())?.voiceRef);
  const narratorRef = voiceOf(NARRATOR_NAME) ?? args.bookVoice;
  const guideRef = cast.some((m) => m.role === "guide") ? voiceOf(GUIDE_NAME) : null;

  const maxChars = chunkCharsFor(args.primary);
  const segments = row?.speakerTranscript ? parseSpeakerTranscript(row.speakerTranscript) : [];
  // A speaker transcript only exists when the book was run in multi-voice mode.
  const castMode =
    segments.length > 0 &&
    speakerPlanIsFaithful(segments, args.transcript) &&
    cast.some((m) => m.role === "character" && m.voiceRef);

  if (!castMode && !guideRef) return undefined;

  const narration: PlannedChunk[] = castMode
    ? planCastChunks({
        segments,
        voiceFor: (speaker) => (speaker === NARRATOR_NAME ? narratorRef : voiceOf(speaker) ?? narratorRef),
        maxChars,
      })
    : planChunks(args.transcript, "", maxChars).map((c) => ({ ...c, voice: narratorRef }));

  const commentaryVoice = guideRef ?? narratorRef;
  const commentary: PlannedChunk[] = args.commentary.trim()
    ? chunkText(args.commentary.trim(), maxChars)
        .filter((t) => t.trim())
        .map((text, idx) => ({ kind: "commentary" as const, idx, text, voice: commentaryVoice }))
    : [];
  return [...narration, ...commentary];
}
