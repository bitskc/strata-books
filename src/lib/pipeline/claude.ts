/**
 * LLM-powered segmentation, commentary, and abridgment generation.
 *
 * Supports multiple providers via the llm.ts abstraction layer.
 * Defaults to Anthropic/Claude when no provider is specified.
 *
 * Segmentation strategy:
 *  - The LLM returns ONLY metadata (no transcript text) to stay within token limits.
 *  - Each segment includes a `startMarker` (first 60 chars) so we can locate it
 *    in the original text and slice out the actual transcript ourselves.
 *  - This keeps the JSON output tiny (< 2K tokens) regardless of book length.
 */

import { llmComplete, type LLMConfig } from "./llm";
import {
  buildVerificationPrompt,
  parseVerification,
  type CommentaryVerification,
} from "@/lib/commentary";

export type { LLMConfig };

const DEFAULT_CONFIG: LLMConfig = { provider: "anthropic" };

/**
 * Extract the first JSON value (array or object) from an LLM response.
 * Handles bare JSON and markdown fenced code blocks (```json ... ```).
 */
export function extractJson(text: string, arrayMode: boolean): string | null {
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  const candidate = fenceMatch ? fenceMatch[1].trim() : text;
  const pattern = arrayMode ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
  const match = candidate.match(pattern);
  return match ? match[0] : null;
}

/** Raw metadata the LLM returns (no transcript). */
interface SegmentMeta {
  episodeNumber: number;
  title: string;
  chapterRef: string;
  startMarker: string;      // first 60 chars of this segment (verbatim from text)
  sceneMood: string;
  atmospherePrompt: string;
  segmentType: string;
  mustRead: boolean;
  characters: string[];
  mostQuotedPassages: string[];
}

/** Full segment with transcript attached by our splitter. */
export interface EpisodeSegment extends SegmentMeta {
  transcript: string;
}

export interface AbridgmentResult {
  standard: string;
  essentials: string;
  highlights: string;
}

/** A sentence-range cut-list from the LLM: keep sentences [start, end] inclusive. */
export interface SentenceRange {
  startSentence: number;
  endSentence: number;
}

/** Raw LLM response for abridgment cut-lists. */
interface AbridgmentCutList {
  standard: SentenceRange[];
  essentials: SentenceRange[];
  highlights: SentenceRange[];
}

/**
 * Split text into sentences on sentence-ending punctuation. Returns the array
 * of sentences (with their trailing punctuation/whitespace trimmed).
 * Exported for testing.
 */
export function splitIntoSentences(text: string): string[] {
  // Match sentence-ending punctuation followed by whitespace or end of string.
  // Keeps the punctuation with the sentence.
  const matches = text.match(/[^.!?]*[.!?]+(?=\s|$)|[^.!?]+$/g);
  if (!matches) return [text];
  return matches.map((s) => s.trim()).filter((s) => s.length > 0);
}

/**
 * Given a list of sentences and a cut-list of {startSentence, endSentence}
 * ranges (1-indexed, inclusive), join the selected sentences into text.
 * Exported for testing.
 */
export function applyCutList(sentences: string[], ranges: SentenceRange[]): string {
  if (ranges.length === 0) return "";
  const parts: string[] = [];
  for (const range of ranges) {
    // 1-indexed → 0-indexed; clamp to valid bounds
    const start = Math.max(0, range.startSentence - 1);
    const end = Math.min(sentences.length - 1, range.endSentence - 1);
    if (start > end) continue;
    parts.push(sentences.slice(start, end + 1).join(" "));
  }
  return parts.join(" ");
}

// ---------------------------------------------------------------------------
// Episode length presets
// ---------------------------------------------------------------------------

export type EpisodeLength = "short" | "medium" | "long";

const EPISODE_LENGTH_CONFIG: Record<EpisodeLength, { minutes: string; words: string; guidance: string }> = {
  short:  { minutes: "3–7",   words: "600–1,400",   guidance: "Break at scene or chapter boundaries. Prefer shorter, bite-sized episodes." },
  medium: { minutes: "10–18", words: "1,800–3,200",  guidance: "Align episodes to chapter boundaries where possible. Combine short chapters; split very long chapters at natural scene breaks." },
  long:   { minutes: "20–30", words: "3,600–5,400",  guidance: "Each episode should ideally correspond to one or more full chapters. Only split mid-chapter if a chapter exceeds ~35 minutes of narration. Always break at a scene or paragraph boundary, never mid-sentence." },
};

// ---------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------

function buildSegmentationPrompt(episodeLength: EpisodeLength = "long"): string {
  const cfg = EPISODE_LENGTH_CONFIG[episodeLength];
  return `You are segmenting a classic novel into ${cfg.minutes} minute listening episodes for an audio platform.

Given the book text, identify natural episode breaks (chapter or scene boundaries).
Each episode should cover roughly ${cfg.words} words (${cfg.minutes} min at 180 wpm).
${cfg.guidance}

For EACH episode return a JSON object with these fields ONLY — do NOT include the episode text itself:
- episodeNumber: integer starting at 1
- title: string — compelling episode title (not just "Chapter X")
- chapterRef: string — e.g. "Book 1, Chapter 3"
- startMarker: string — copy the EXACT first 60 characters of this episode from the text (used to find it programmatically)
- sceneMood: one of: tense | reflective | joyful | tragic | mysterious | comedic | philosophical | dramatic
- atmospherePrompt: specific sound design prompt (e.g. "Quiet monastery at dawn, distant bells, stone acoustics")
- segmentType: one of: exposition | dialogue_heavy | action | introspective | climax
- mustRead: boolean — true if this is a pivotal, unmissable scene
- characters: array of character names present
- mostQuotedPassages: array of 1-3 memorable quotes (exact text, under 50 words each)

Return ONLY a valid JSON array. No markdown, no explanation, no transcript text.`;
}

const COMMENTARY_PROMPT = `You are a literary scholar writing guided audio commentary for a classic novel episode.

Write a 60–120 second spoken commentary (130–250 words) to insert after the narration. It should:
- Briefly contextualize what just happened and why it matters
- Highlight the author's craft (themes, symbolism, character psychology)
- Connect this episode to the larger arc of the novel
- Be conversational, engaging, and accessible to a general audience
- End with a brief "what to watch for next" teaser

CRITICAL — GROUNDING: Base every factual claim ONLY on the episode text provided above.
Do not invent events, characters, quotes, or details that are not present in that text.
Interpretation and analysis are welcome; fabricated plot facts are not. If you are unsure
whether something happened in this episode, do not assert it.

Write ONLY the commentary text. No labels, no markdown.`;

// Cap the transcript we feed the model. Most 20–30 min episodes are well under
// this; longer ones are truncated with an explicit note rather than silently
// cut to the first few thousand chars (which produced ungrounded commentary).
const COMMENTARY_TRANSCRIPT_CHAR_CAP = 48_000;

const ABRIDGMENT_PROMPT = `Create abridged versions of a novel episode for listeners with different time constraints.

You will receive a NUMBERED sentence list. Return ONLY valid JSON with sentence-range cut-lists — arrays of {startSentence, endSentence} indices (1-indexed, inclusive) specifying which sentences to KEEP:

1. STANDARD (60–70% of original): Remove repetition and minor details but keep all plot points.
2. ESSENTIALS (35–45% of original): Keep only critical scenes, key character moments, and plot-essential dialogue.
3. HIGHLIGHTS (15–20% of original): The single most important moment — like a "previously on" recap.

Return ONLY valid JSON: {"standard": [{"startSentence": 1, "endSentence": 5}, ...], "essentials": [...], "highlights": [...]}`;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Given metadata with startMarkers, slice the source text into transcripts.
 * Each segment runs from its startMarker to the next segment's startMarker.
 */
export function attachTranscripts(
  text: string,
  metas: SegmentMeta[]
): EpisodeSegment[] {
  // Find each marker position in the text
  const positions: number[] = metas.map((m) => {
    // startMarker may have whitespace differences — normalise slightly
    const idx = text.indexOf(m.startMarker.slice(0, 60));
    return idx === -1 ? -1 : idx;
  });

  const segments: EpisodeSegment[] = [];
  for (let i = 0; i < metas.length; i++) {
    const start = positions[i];
    if (start === -1) continue; // couldn't locate — skip

    // End is either the start of the next located segment or end of text
    let end = text.length;
    for (let j = i + 1; j < metas.length; j++) {
      if (positions[j] !== -1) {
        end = positions[j];
        break;
      }
    }

    segments.push({
      ...metas[i],
      transcript: text.slice(start, end).trim(),
    });
  }
  return segments;
}

// ---------------------------------------------------------------------------
// Exported functions
// ---------------------------------------------------------------------------

/**
 * Segment the text into episodes.
 * The LLM returns only metadata; we extract transcripts ourselves.
 */
export async function segmentBook(
  cleanText: string,
  bookTitle: string,
  author: string,
  llmConfig: LLMConfig = DEFAULT_CONFIG,
  customInstructions?: string,
  episodeLength: EpisodeLength = "long",
): Promise<EpisodeSegment[]> {
  // Split into ~25,000 char chunks — small enough for reliable processing on
  // rate-limited providers (Gemini free tier) while still being efficient.
  const CHUNK_SIZE = 25000;
  const chunks: string[] = [];
  for (let i = 0; i < cleanText.length; i += CHUNK_SIZE) {
    chunks.push(cleanText.slice(i, i + CHUNK_SIZE));
  }

  const allMetas: EpisodeSegment[] = [];
  let episodeOffset = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const customBlock = customInstructions ? `\n\nAdditional instructions from the user:\n${customInstructions}\n` : "";
    const prompt = `Book: "${bookTitle}" by ${author}\nChunk ${i + 1} of ${chunks.length}:\n\n${chunk}${customBlock}\n\n${buildSegmentationPrompt(episodeLength)}`;

    const raw = await llmComplete(llmConfig, prompt, "fast", 4096);
    const jsonStr = extractJson(raw, true);
    if (!jsonStr) {
      console.error(`Segmentation chunk ${i + 1}: no JSON array found in response`);
      continue;
    }

    let metas: SegmentMeta[];
    try {
      metas = JSON.parse(jsonStr) as SegmentMeta[];
    } catch (err) {
      console.error(`Segmentation chunk ${i + 1}: JSON parse error —`, err);
      continue;
    }

    // Renumber episodes provisionally to account for prior chunks; the final
    // sequential renumber at the end of segmentBook will close any gaps.
    for (const m of metas) {
      m.episodeNumber = ++episodeOffset;
    }

    // Attach transcripts for this chunk (may drop entries whose startMarker
    // couldn't be located — so we renumber after all chunks are assembled)
    const withTranscripts = attachTranscripts(chunk, metas);
    allMetas.push(...withTranscripts);
  }

  // Re-number sequentially (1-based) to close any gaps left by dropped segments
  allMetas.forEach((seg, idx) => { seg.episodeNumber = idx + 1; });

  return allMetas;
}

/**
 * Generate guided commentary for a single episode segment.
 */
export async function generateCommentary(
  segment: EpisodeSegment,
  bookTitle: string,
  author: string,
  llmConfig: LLMConfig = DEFAULT_CONFIG,
  customInstructions?: string,
  commentaryPrompt?: string,
): Promise<string> {
  const customBlock = customInstructions ? `\n\nAdditional instructions from the user:\n${customInstructions}\n` : "";
  const basePrompt = commentaryPrompt || COMMENTARY_PROMPT;

  // Feed the FULL episode text (capped), not the first 3,000 chars — commentary
  // must be grounded in the whole episode, not just its opening.
  const full = segment.transcript;
  const truncated = full.length > COMMENTARY_TRANSCRIPT_CHAR_CAP;
  const episodeText = truncated
    ? full.slice(0, COMMENTARY_TRANSCRIPT_CHAR_CAP) +
      "\n\n[Episode text truncated for length — base commentary only on the text shown.]"
    : full;

  const prompt = `Book: "${bookTitle}" by ${author}\nEpisode ${segment.episodeNumber}: "${segment.title}"\nChapter ref: ${segment.chapterRef}\n\nFull episode text:\n${episodeText}${customBlock}\n\n${basePrompt}`;

  const raw = await llmComplete(llmConfig, prompt, "quality", 1024);
  return raw.trim();
}

/**
 * Automated grounding check: does the commentary reference only things present
 * in the episode transcript? Returns a conservative not-grounded verdict on any
 * failure so nothing hallucinated can auto-pass into the review queue as clean.
 */
export async function verifyCommentary(
  commentary: string,
  transcript: string,
  llmConfig: LLMConfig = DEFAULT_CONFIG,
): Promise<CommentaryVerification> {
  const cappedTranscript =
    transcript.length > COMMENTARY_TRANSCRIPT_CHAR_CAP
      ? transcript.slice(0, COMMENTARY_TRANSCRIPT_CHAR_CAP)
      : transcript;
  const prompt = buildVerificationPrompt(commentary, cappedTranscript);
  try {
    const raw = await llmComplete(llmConfig, prompt, "fast", 512);
    const verdict = parseVerification(raw);
    return { ...verdict, model: llmConfig.model ?? llmConfig.provider };
  } catch (err) {
    return {
      grounded: false,
      issues: [`Verification failed: ${err instanceof Error ? err.message : String(err)}`],
      confidence: 0,
      model: llmConfig.model ?? llmConfig.provider,
    };
  }
}

/**
 * Generate three abridgment levels for a single episode.
 */
export async function generateAbridgments(
  segment: EpisodeSegment,
  llmConfig: LLMConfig = DEFAULT_CONFIG,
  customInstructions?: string,
): Promise<AbridgmentResult> {
  const customBlock = customInstructions ? `\n\nAdditional instructions from the user:\n${customInstructions}\n` : "";

  // Split into sentences and build a numbered list for the LLM
  const sentences = splitIntoSentences(segment.transcript);
  const numberedList = sentences.map((s, i) => `${i + 1}. ${s}`).join("\n");

  const prompt = `Episode: "${segment.title}"\n\nNumbered sentence list:\n${numberedList}${customBlock}\n\n${ABRIDGMENT_PROMPT}`;

  const raw = await llmComplete(llmConfig, prompt, "fast", 4096);
  const jsonStr = extractJson(raw, false);

  if (jsonStr) {
    try {
      const cutList = JSON.parse(jsonStr) as AbridgmentCutList;
      return {
        standard: applyCutList(sentences, cutList.standard ?? []),
        essentials: applyCutList(sentences, cutList.essentials ?? []),
        highlights: applyCutList(sentences, cutList.highlights ?? []),
      };
    } catch {
      // Fall through to fallback below
    }
  }

  // Fallback: keep first ~60% / 40% / 18% of sentences (not a mid-sentence slice)
  const n = sentences.length;
  return {
    standard: sentences.slice(0, Math.ceil(n * 0.65)).join(" "),
    essentials: sentences.slice(0, Math.ceil(n * 0.4)).join(" "),
    highlights: sentences.slice(0, Math.ceil(n * 0.18)).join(" "),
  };
}

// ---------------------------------------------------------------------------
// Speaker annotation
// ---------------------------------------------------------------------------

const SPEAKER_ANNOTATION_PROMPT = `You are annotating a novel transcript with speaker tags for multi-voice audiobook production.

Given the text and a list of characters, insert speaker tags in the format [SPEAKER:Name] before each segment of speech or narration. Use [SPEAKER:Narrator] for all non-dialogue narration text.

Rules:
- Every piece of text must be preceded by a speaker tag
- Use the EXACT character names from the provided list
- Narration (everything not inside quotation marks or clearly attributed dialogue) gets [SPEAKER:Narrator]
- Dialogue gets [SPEAKER:CharacterName] for the character speaking
- If you cannot determine the speaker, use [SPEAKER:Narrator]
- Do NOT alter, summarize, or omit any of the original text
- Do NOT add any commentary, explanation, or markdown
- Output ONLY the annotated text

Example:
[SPEAKER:Narrator] The room fell silent as he entered. [SPEAKER:Elizabeth] "I did not expect to see you here," she said coldly. [SPEAKER:Narrator] He removed his hat and stepped forward. [SPEAKER:Darcy] "Nor I you," he replied.`;

/**
 * Annotate a transcript with [SPEAKER:Name] tags for multi-voice TTS.
 * Returns the full text with speaker tags inserted.
 */
export async function annotateTranscriptSpeakers(
  transcript: string,
  characters: string[],
  llmConfig: LLMConfig = DEFAULT_CONFIG,
): Promise<string> {
  const charList = characters.length > 0
    ? characters.join(", ")
    : "No specific characters identified — use [SPEAKER:Narrator] for all text";

  const prompt = `Characters in this scene: ${charList}\n\nOriginal text:\n${transcript}\n\n${SPEAKER_ANNOTATION_PROMPT}`;

  const raw = await llmComplete(llmConfig, prompt, "fast", 8192);
  return raw.trim();
}

// ---------------------------------------------------------------------------
// ElevenLabs Studio export
// ---------------------------------------------------------------------------

export interface ElevenLabsNode {
  voice_id: string;
  text: string;
  type: "tts_node";
}

export interface ElevenLabsBlock {
  sub_type: "p" | "h1" | "h2";
  nodes: ElevenLabsNode[];
}

export interface ElevenLabsChapter {
  name: string;
  blocks: ElevenLabsBlock[];
}

/**
 * Parse a speaker-annotated transcript into structured segments.
 * Input: "[SPEAKER:Narrator] He walked in. [SPEAKER:Darcy] "Hello," he said."
 * Output: [{ speaker: "Narrator", text: "He walked in. " }, { speaker: "Darcy", text: "\"Hello,\" he said." }]
 */
export function parseSpeakerTranscript(
  annotated: string,
): Array<{ speaker: string; text: string }> {
  const segments: Array<{ speaker: string; text: string }> = [];
  const pattern = /\[SPEAKER:([^\]]+)\]\s*/g;
  let lastIndex = 0;
  let lastSpeaker: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(annotated)) !== null) {
    // Capture text between previous tag and this one
    if (lastSpeaker !== null) {
      const text = annotated.slice(lastIndex, match.index).trim();
      if (text) segments.push({ speaker: lastSpeaker, text });
    }
    lastSpeaker = match[1];
    lastIndex = match.index + match[0].length;
  }

  // Capture trailing text after the last tag
  if (lastSpeaker !== null) {
    const text = annotated.slice(lastIndex).trim();
    if (text) segments.push({ speaker: lastSpeaker, text });
  }

  // If no tags were found, return everything as Narrator
  if (segments.length === 0 && annotated.trim()) {
    segments.push({ speaker: "Narrator", text: annotated.trim() });
  }

  return segments;
}

/**
 * Build the ElevenLabs Studio `from_content_json` structure from processed episodes.
 *
 * @param episodes - Array of { title, speakerTranscript, commentary? }
 * @param voiceMap - Map of character name → ElevenLabs voice_id
 * @param narratorVoiceId - Voice ID for the narrator
 * @param includeCommentary - Whether to add commentary as a block after the transcript
 */
export function buildElevenLabsProjectJson(
  episodes: Array<{
    title: string;
    speakerTranscript: string;
    commentary?: string;
  }>,
  voiceMap: Record<string, string>,
  narratorVoiceId: string,
  includeCommentary: boolean = true,
): ElevenLabsChapter[] {
  return episodes.map((ep) => {
    const blocks: ElevenLabsBlock[] = [];

    // Chapter title
    blocks.push({
      sub_type: "h1",
      nodes: [{ voice_id: narratorVoiceId, text: ep.title, type: "tts_node" }],
    });

    // Speaker-annotated transcript → blocks
    const segments = parseSpeakerTranscript(ep.speakerTranscript);
    for (const seg of segments) {
      const vid = seg.speaker === "Narrator"
        ? narratorVoiceId
        : (voiceMap[seg.speaker] || narratorVoiceId);
      blocks.push({
        sub_type: "p",
        nodes: [{ voice_id: vid, text: seg.text, type: "tts_node" }],
      });
    }

    // Commentary at the end
    if (includeCommentary && ep.commentary) {
      blocks.push({
        sub_type: "h2",
        nodes: [{ voice_id: narratorVoiceId, text: "Commentary", type: "tts_node" }],
      });
      blocks.push({
        sub_type: "p",
        nodes: [{ voice_id: narratorVoiceId, text: ep.commentary, type: "tts_node" }],
      });
    }

    return { name: ep.title, blocks };
  });
}
