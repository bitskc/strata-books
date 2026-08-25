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

// ---------------------------------------------------------------------------
// Text boundary detection
// ---------------------------------------------------------------------------

/** Regex matching common chapter/part/book headings at the start of a line. */
const CHAPTER_HEADING_RE =
  /^(?:chapter\s+(?:\w+|\d+)|part\s+(?:\w+|\d+)|book\s+(?:\w+|\d+)|prologue|epilogue|preface|introduction)/gim;

/**
 * Snap a target cut position to the nearest natural boundary.
 * Prefers a chapter heading boundary; falls back to a paragraph break (\n\n).
 * `minPos` prevents looking back further than 50 % of the chunk.
 * Returns the adjusted position (always <= targetPos).
 */
export function snapToNaturalBoundary(
  text: string,
  targetPos: number,
  minPos: number = 0,
): number {
  if (targetPos >= text.length) return text.length;

  // Don't look back more than halfway between minPos and targetPos
  const floorPos = minPos + Math.floor((targetPos - minPos) * 0.5);

  // 1. Try to break just before a chapter heading
  CHAPTER_HEADING_RE.lastIndex = 0;
  let lastHeadingPos = -1;
  const region = text.slice(0, targetPos);
  let match: RegExpExecArray | null;
  while ((match = CHAPTER_HEADING_RE.exec(region)) !== null) {
    if (match.index >= floorPos) {
      lastHeadingPos = match.index;
    }
  }
  if (lastHeadingPos > minPos) return lastHeadingPos;

  // 2. Fall back to paragraph boundary (\n\n)
  const paraBreak = text.lastIndexOf("\n\n", targetPos);
  if (paraBreak >= floorPos) return paraBreak + 2; // position after the blank line

  // 3. Last resort: keep original position
  return targetPos;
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

function buildSegmentationPrompt(episodeLength: EpisodeLength = "long", atmosphereStyle?: string): string {
  const cfg = EPISODE_LENGTH_CONFIG[episodeLength];
  const atmosphereLine = atmosphereStyle
    ? `\nAtmosphere style for this book: ${atmosphereStyle}. All atmospherePrompt values must reflect this style.`
    : "";
  return `You are segmenting a classic novel into ${cfg.minutes} minute listening episodes for an audio platform.

Given the book text, identify natural episode breaks (chapter or scene boundaries).
Each episode should cover roughly ${cfg.words} words (${cfg.minutes} min at 180 wpm).
${cfg.guidance}${atmosphereLine}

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

Write ONLY the commentary text. No labels, no markdown.`;

const INTRO_PROMPT = `Write a short spoken intro for an audiobook episode (25–45 words, about 12–18 seconds of audio).

For the FIRST episode (episode 1) use this structure:
"Welcome to [title] by [author]. In today's opening episode, [one punchy sentence previewing what happens]."

For all other episodes use:
"Welcome back to [title]. In today's episode, [one punchy sentence previewing what happens]."

Rules:
- Warm, inviting, conversational tone — a host speaking directly to the listener
- The preview sentence should be enticing but not spoil the ending
- Do NOT include labels, markdown, or quotation marks around the whole intro
- Write ONLY the spoken text`;

const ABRIDGMENT_PROMPT = `Create abridged versions of a novel episode for listeners with different time constraints.

1. STANDARD (60–70% of original): Remove repetition and minor details but keep all plot points.
2. ESSENTIALS (35–45% of original): Keep only critical scenes, key character moments, and plot-essential dialogue.
3. HIGHLIGHTS (15–20% of original): The single most important moment — like a "previously on" recap.

Return ONLY valid JSON: {"standard": "...", "essentials": "...", "highlights": "..."}`;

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
  // Find each marker position in the text, tracking search offset to avoid O(n²)
  let searchOffset = 0;
  const positions: number[] = metas.map((m) => {
    // startMarker may have whitespace differences — normalise slightly
    const marker = m.startMarker.slice(0, 60);
    const idx = text.indexOf(marker, searchOffset);
    if (idx !== -1) searchOffset = idx + marker.length;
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
  atmosphereStyle?: string,
): Promise<EpisodeSegment[]> {
  // Split into ~25,000 char chunks, snapping boundaries to chapter headings
  // or paragraph breaks so we never cut mid-sentence.
  const CHUNK_SIZE = 25000;
  const chunks: string[] = [];
  let offset = 0;
  while (offset < cleanText.length) {
    const rawEnd = Math.min(offset + CHUNK_SIZE, cleanText.length);
    const breakAt =
      rawEnd >= cleanText.length
        ? cleanText.length
        : snapToNaturalBoundary(cleanText, rawEnd, offset);
    // Safety: always advance at least 1 char to prevent infinite loops
    const safeBreakAt = breakAt <= offset ? rawEnd : breakAt;
    chunks.push(cleanText.slice(offset, safeBreakAt));
    offset = safeBreakAt;
  }

  const allMetas: EpisodeSegment[] = [];
  let episodeOffset = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const customBlock = customInstructions ? `\n\nAdditional instructions from the user:\n${customInstructions}\n` : "";
    const prompt = `Book: "${bookTitle}" by ${author}\nChunk ${i + 1} of ${chunks.length}:\n\n${chunk}${customBlock}\n\n${buildSegmentationPrompt(episodeLength, atmosphereStyle)}`;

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
 * Generate a short spoken intro for an episode (welcome + episode preview).
 */
export async function generateEpisodeIntro(
  episodeNumber: number,
  episodeTitle: string,
  bookTitle: string,
  author: string,
  transcript: string,
  llmConfig: LLMConfig = DEFAULT_CONFIG,
): Promise<string> {
  const isFirst = episodeNumber === 1;
  const prompt = `Book: "${bookTitle}" by ${author}
Episode ${episodeNumber}: "${episodeTitle}"
${isFirst ? "" : ""}
Episode excerpt (first 600 chars):
${transcript.slice(0, 600)}

${INTRO_PROMPT}`;

  const raw = await llmComplete(llmConfig, prompt, "fast", 256);
  return raw.trim();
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
  const prompt = `Book: "${bookTitle}" by ${author}\nEpisode ${segment.episodeNumber}: "${segment.title}"\nChapter ref: ${segment.chapterRef}\n\nEpisode text (first 5000 chars):\n${segment.transcript.slice(0, 5000)}${customBlock}\n\n${basePrompt}`;

  const MIN_COMMENTARY_CHARS = 200;
  const raw = await llmComplete(llmConfig, prompt, "quality", 2048);
  const trimmed = raw.trim();

  // Retry once if the LLM produced an unusually short commentary
  if (trimmed.length < MIN_COMMENTARY_CHARS) {
    console.warn(`[generateCommentary] ep${segment.episodeNumber}: commentary too short (${trimmed.length} chars), retrying…`);
    const retryPrompt = `${prompt}\n\nIMPORTANT: Your response MUST be at least 130 words (roughly 60 seconds of spoken audio). Do not abbreviate or summarize in one sentence.`;
    const retryRaw = await llmComplete(llmConfig, retryPrompt, "quality", 2048);
    const retryTrimmed = retryRaw.trim();
    if (retryTrimmed.length > trimmed.length) return retryTrimmed;
  }

  return trimmed;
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
  const prompt = `Episode: "${segment.title}"\n\nFull text:\n${segment.transcript}${customBlock}\n\n${ABRIDGMENT_PROMPT}`;

  const raw = await llmComplete(llmConfig, prompt, "fast", 4096);
  const jsonStr = extractJson(raw, false);
  if (!jsonStr) {
    return {
      standard: segment.transcript,
      essentials: segment.transcript.slice(0, Math.floor(segment.transcript.length * 0.4)),
      highlights: segment.transcript.slice(0, Math.floor(segment.transcript.length * 0.18)),
    };
  }

  try {
    return JSON.parse(jsonStr) as AbridgmentResult;
  } catch {
    return {
      standard: segment.transcript,
      essentials: segment.transcript.slice(0, Math.floor(segment.transcript.length * 0.4)),
      highlights: segment.transcript.slice(0, Math.floor(segment.transcript.length * 0.18)),
    };
  }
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

// ---------------------------------------------------------------------------
// Gutenberg text cleanup (audiobook mode)
// ---------------------------------------------------------------------------

const GUTENBERG_CLEAN_PROMPT = `You are preparing a Project Gutenberg text file for professional audiobook narration.

Your task:
1. REMOVE all Project Gutenberg boilerplate — the standard legal header (everything before the actual text begins, e.g. "The Project Gutenberg eBook of...", "START OF THE PROJECT GUTENBERG EBOOK"), the standard license footer (everything after the actual text ends, e.g. "END OF THE PROJECT GUTENBERG EBOOK", "Produced by...", "Updated editions will replace the previous one"), transcriber's notes, and any HTML/markup artifacts.
2. REMOVE table of contents listings (chapter lists at the start), but KEEP chapter headings in the body text.
3. REMOVE extraneous front matter that is NOT part of the novel's actual narrative:
   - Translator's prefaces, translator's notes, translator's introductions
   - Editor's prefaces, editor's introductions, editor's notes
   - Publisher prefaces, notes about the edition
   - Dedications, epigraphs, forewords written by someone other than the author
   - Bibliographic notes, publication history, "About this edition" sections
   - HOWEVER: keep the author's own preface or prologue if it is part of the story
4. NORMALIZE for spoken narration:
   - Expand abbreviations that would sound odd when read aloud (e.g. "Mr." → "Mr", "Dr." → "Dr", "Mrs." → "Mrs" — remove the period so TTS doesn't pause)
   - Spell out Roman numerals used as chapter numbers (e.g. "CHAPTER I" → "CHAPTER ONE")
   - Remove footnote markers (e.g. [1], *, †) — the footnote text itself should also be removed or integrated only if it's essential to understanding
   - Ensure chapter and section headings are on their own lines
5. PRESERVE everything else exactly — all dialogue, narrative text, paragraph structure, and the author's own words must be unchanged.

Return ONLY the cleaned text. No commentary, no explanation.`;

/**
 * Use the LLM to strip Project Gutenberg boilerplate and normalize a text
 * for clean audiobook narration.
 *
 * For long texts, processes the first 8,000 chars (header cleanup) and last
 * 4,000 chars (footer cleanup) while keeping the middle verbatim.
 */
export async function cleanGutenbergText(
  rawText: string,
  bookTitle: string,
  author: string,
  llmConfig: LLMConfig = DEFAULT_CONFIG,
): Promise<string> {
  // For large texts, only the header and footer need LLM cleaning.
  // The middle body text is left verbatim (just normalization handled later).
  const HEAD_SIZE = 20000;
  const TAIL_SIZE = 4000;

  if (rawText.length <= HEAD_SIZE + TAIL_SIZE) {
    // Short book — clean the whole thing in one pass
    const prompt = `Book: "${bookTitle}" by ${author}\n\n${rawText}\n\n${GUTENBERG_CLEAN_PROMPT}`;
    const cleaned = await llmComplete(llmConfig, prompt, "fast", 8192);
    return cleaned.trim();
  }

  // Long book — clean head + tail, keep middle verbatim
  const head = rawText.slice(0, HEAD_SIZE);
  const middle = rawText.slice(HEAD_SIZE, rawText.length - TAIL_SIZE);
  const tail = rawText.slice(rawText.length - TAIL_SIZE);

  const results = await Promise.allSettled([
    llmComplete(
      llmConfig,
      `Book: "${bookTitle}" by ${author}\n\nThis is the BEGINNING section of the text. Remove all Gutenberg header boilerplate, translator/editor introductions, prefaces (unless by the author as part of the story), and table of contents. Keep only the actual novel text.\n\n${head}\n\n${GUTENBERG_CLEAN_PROMPT}`,
      "fast",
      8192,
    ).then((r) => r.trim()),
    llmComplete(
      llmConfig,
      `Book: "${bookTitle}" by ${author}\n\nThis is the ENDING section of the text. Remove all Gutenberg footer boilerplate but keep the actual book text. Return empty string if only boilerplate remains.\n\n${tail}\n\n${GUTENBERG_CLEAN_PROMPT}`,
      "fast",
      4096,
    ).then((r) => r.trim()),
  ]);

  // Fall back to raw head/tail if LLM call failed
  const cleanedHead = results[0].status === "fulfilled" ? results[0].value : head;
  const cleanedTail = results[1].status === "fulfilled" ? results[1].value : tail;
  if (results[0].status === "rejected") console.error("[cleanGutenbergText] Head cleaning failed, using raw:", results[0].reason);
  if (results[1].status === "rejected") console.error("[cleanGutenbergText] Tail cleaning failed, using raw:", results[1].reason);

  return [cleanedHead, middle, cleanedTail].filter(Boolean).join("\n\n");
}

/**
 * Split a cleaned book text into chapter segments by detecting chapter headings.
 * Falls back to fixed-size chunks if no chapter headings are found.
 * Returns array of { chapterNumber, title, text }.
 */
export function splitIntoChapters(
  text: string,
  maxCharsPerSegment: number = 40000,
): Array<{ chapterNumber: number; title: string; text: string }> {
  // Match common chapter heading patterns (case-insensitive, at start of line)
  const chapterPattern = /^(chapter\s+(?:\w+|\d+)[^\n]*|part\s+(?:\w+|\d+)[^\n]*|book\s+(?:\w+|\d+)[^\n]*|prologue[^\n]*|epilogue[^\n]*|preface[^\n]*|introduction[^\n]*)/gim;

  const matches: Array<{ index: number; title: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = chapterPattern.exec(text)) !== null) {
    matches.push({ index: m.index, title: m[0].trim() });
  }

  if (matches.length === 0) {
    // No chapter headings found — split into fixed chunks
    const chunks: Array<{ chapterNumber: number; title: string; text: string }> = [];
    let i = 0;
    let chapterNum = 1;
    while (i < text.length) {
      const end = Math.min(i + maxCharsPerSegment, text.length);
      // Try to break at a paragraph boundary
      let breakAt = end;
      if (end < text.length) {
        const paraBreak = text.lastIndexOf("\n\n", end);
        if (paraBreak > i + maxCharsPerSegment * 0.5) breakAt = paraBreak;
      }
      chunks.push({
        chapterNumber: chapterNum++,
        title: `Part ${chapterNum - 1}`,
        text: text.slice(i, breakAt).trim(),
      });
      i = breakAt;
    }
    return chunks;
  }

  // Build chapter segments from match positions
  const chapters: Array<{ chapterNumber: number; title: string; text: string }> = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const chapterText = text.slice(start, end).trim();

    // If a chapter is too long, split it into sub-chunks
    if (chapterText.length > maxCharsPerSegment) {
      let offset = 0;
      let part = 1;
      while (offset < chapterText.length) {
        const chunkEnd = Math.min(offset + maxCharsPerSegment, chapterText.length);
        let breakAt = chunkEnd;
        if (chunkEnd < chapterText.length) {
          const paraBreak = chapterText.lastIndexOf("\n\n", chunkEnd);
          if (paraBreak > offset + maxCharsPerSegment * 0.5) breakAt = paraBreak;
        }
        chapters.push({
          chapterNumber: chapters.length + 1,
          title: part === 1 ? matches[i].title : `${matches[i].title} (continued)`,
          text: chapterText.slice(offset, breakAt).trim(),
        });
        offset = breakAt;
        part++;
      }
    } else {
      chapters.push({
        chapterNumber: chapters.length + 1,
        title: matches[i].title,
        text: chapterText,
      });
    }
  }

  return chapters.filter((c) => c.text.length > 50); // drop any empty stubs
}
