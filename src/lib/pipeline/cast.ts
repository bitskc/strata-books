/**
 * Multi-voice casting: who speaks (from the speaker-annotated transcript),
 * which voice each speaker gets, and how a cast episode is cut into chunks.
 * Pure functions — no DB, no provider calls.
 */

import { chunkText } from "@/lib/pipeline/chunk";
import type { PlannedChunk } from "@/lib/pipeline/narration-queue";
import type { CatalogVoice, VoiceGender } from "@/lib/voice-catalogue";

export type CastRole = "narrator" | "guide" | "character";
export type AgeBand = "child" | "young" | "adult" | "senior";

export interface CastMember {
  name: string;
  role: CastRole;
  gender: VoiceGender | null;
  ageBand: AgeBand | null;
  /** Free-text traits ("stern, gravelly") matched against voice tone words. */
  traits: string | null;
  linesCount: number;
  /** Catalogue ref ("kokoro:bf_emma"), a blend, or null = unassigned. */
  voiceRef: string | null;
  /** Locked members are never changed by auto-cast. */
  locked: boolean;
}

export interface SpeakerStats {
  name: string;
  lines: number;
  chars: number;
  /** Episodes the speaker appears in (drives "distinct voices in a shared scene"). */
  episodeIds: number[];
}

export const NARRATOR_NAME = "Narrator";

/** Per-speaker usage across episodes, narrator excluded, busiest first. */
export function analyzeSpeakers(
  episodes: { episodeId: number; segments: { speaker: string; text: string }[] }[]
): SpeakerStats[] {
  const map = new Map<string, SpeakerStats>();
  for (const ep of episodes) {
    for (const seg of ep.segments) {
      if (seg.speaker === NARRATOR_NAME) continue;
      const s = map.get(seg.speaker) ?? { name: seg.speaker, lines: 0, chars: 0, episodeIds: [] };
      s.lines++;
      s.chars += seg.text.length;
      if (!s.episodeIds.includes(ep.episodeId)) s.episodeIds.push(ep.episodeId);
      map.set(seg.speaker, s);
    }
  }
  return [...map.values()].sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name));
}

const share = (a: number[], b: number[]) => a.some((x) => b.includes(x));

/** How many top speakers count as "major" (must sound distinct from anyone they share a scene with). */
export const MAJOR_CHARACTERS = 6;

export interface AutoCastOptions {
  /** Voices to cast from (already filtered by provider / hidden). */
  pool: readonly CatalogVoice[];
}

/**
 * Assign voices to unlocked cast members.
 *  - narrator first, then guide (different voice and, when possible, gender);
 *  - characters by busiest first; a voice is never given to two speakers who
 *    share an episode, and never to the narrator/guide;
 *  - match on gender, age, trait words; prefer voices nobody uses yet;
 *  - minor characters may reuse a voice only if its holders never share an episode with them.
 * Returns the cast with `voiceRef` filled where a voice was found (else null).
 */
export function autoCast(members: CastMember[], stats: SpeakerStats[], opts: AutoCastOptions): CastMember[] {
  const cast = members.map((m) => ({ ...m }));
  const episodesOf = (name: string) => stats.find((s) => s.name === name)?.episodeIds ?? [];
  const holders = new Map<string, string[]>(); // ref → member names
  const take = (ref: string, name: string) => holders.set(ref, [...(holders.get(ref) ?? []), name]);
  for (const m of cast) if (m.voiceRef) take(m.voiceRef, m.name);

  const rank = (v: CatalogVoice, m: CastMember, role: CastRole): number => {
    let score = 0;
    if (m.gender && v.gender === m.gender) score += 3;
    else if (v.gender === "N" || !m.gender) score += 1;
    if (m.ageBand === "child") score += v.pitch === "high" ? 2 : 0;
    else if (m.ageBand === "young") score += v.pitch === "high" || v.pitch === "mid-high" ? 1 : 0;
    else if (m.ageBand === "senior") score += v.pitch === "low" || v.pitch === "low-mid" ? 1 : 0;
    const words = (m.traits ?? "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
    const hay = [...v.tone, ...v.bestFor].join(" ").toLowerCase();
    for (const w of new Set(words)) if (hay.includes(w)) score += 1;
    if (v.shortlist === role) score += 2;
    if (!holders.has(v.ref)) score += 2; // spread voices across the cast
    return score;
  };

  const pick = (m: CastMember, role: CastRole, blocked: (v: CatalogVoice) => boolean): string | null => {
    const candidates = opts.pool
      .filter((v) => !blocked(v))
      .map((v) => ({ v, s: rank(v, m, role) }))
      .sort((a, b) => b.s - a.s || a.v.ref.localeCompare(b.v.ref));
    return candidates[0]?.v.ref ?? null;
  };

  const narrator = cast.find((m) => m.role === "narrator");
  if (narrator && !narrator.locked && !narrator.voiceRef) {
    narrator.voiceRef = pick(narrator, "narrator", () => false);
    if (narrator.voiceRef) take(narrator.voiceRef, narrator.name);
  }
  const guide = cast.find((m) => m.role === "guide");
  if (guide && !guide.locked && !guide.voiceRef) {
    const narratorGender = opts.pool.find((v) => v.ref === narrator?.voiceRef)?.gender;
    guide.voiceRef =
      pick(guide, "guide", (v) => v.ref === narrator?.voiceRef || v.gender === narratorGender) ??
      pick(guide, "guide", (v) => v.ref === narrator?.voiceRef);
    if (guide.voiceRef) take(guide.voiceRef, guide.name);
  }

  const frame = new Set(cast.filter((m) => m.role !== "character").map((m) => m.voiceRef).filter((r): r is string => !!r));
  const characters = cast
    .filter((m) => m.role === "character")
    .sort((a, b) => b.linesCount - a.linesCount || a.name.localeCompare(b.name));

  characters.forEach((m, i) => {
    if (m.locked || m.voiceRef) return;
    const mine = episodesOf(m.name);
    const major = i < MAJOR_CHARACTERS;
    const conflicts = (ref: string) =>
      (holders.get(ref) ?? []).some((other) => share(mine, episodesOf(other)));
    const ref =
      // Distinct from the frame voices and from everyone they share a scene with.
      pick(m, "character", (v) => frame.has(v.ref) || conflicts(v.ref) || (major && holders.has(v.ref))) ??
      pick(m, "character", (v) => frame.has(v.ref) || conflicts(v.ref));
    m.voiceRef = ref;
    if (ref) take(ref, m.name);
  });

  return cast;
}

// ── Cutting a cast episode into chunks ──────────────────────────────────────

/** Remove inline [SPEAKER:…] tags and normalise whitespace (for faithfulness checks). */
const flat = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * A speaker annotation is trusted only if it kept the text: the segments'
 * combined length is within 5% of the transcript. Otherwise the LLM dropped or
 * invented text and the episode is rendered single-voice from the transcript.
 */
export function speakerPlanIsFaithful(segments: { text: string }[], transcript: string): boolean {
  const want = flat(transcript).length;
  if (want === 0 || segments.length === 0) return false;
  const got = segments.reduce((n, s) => n + flat(s.text).length, 0);
  const ratio = got / want;
  return ratio >= 0.95 && ratio <= 1.05;
}

export interface CastChunkOptions {
  segments: { speaker: string; text: string }[];
  /** Voice for a speaker: its cast voice, else the narrator's. */
  voiceFor: (speaker: string) => string;
  maxChars: number;
}

/**
 * Cut an annotated episode into per-voice chunks, in order. Consecutive turns
 * by the same VOICE are merged (so narration between two lines of the same
 * character doesn't fragment), then each run is split at `maxChars`.
 */
export function planCastChunks(opts: CastChunkOptions): PlannedChunk[] {
  const runs: { voice: string; text: string }[] = [];
  for (const seg of opts.segments) {
    const text = flat(seg.text);
    if (!text) continue;
    const voice = opts.voiceFor(seg.speaker);
    const last = runs[runs.length - 1];
    if (last && last.voice === voice) last.text += ` ${text}`;
    else runs.push({ voice, text });
  }
  const out: PlannedChunk[] = [];
  for (const run of runs) {
    for (const part of chunkText(run.text, opts.maxChars)) {
      if (part.trim()) out.push({ kind: "narration", idx: out.length, text: part, voice: run.voice });
    }
  }
  return out;
}
