/**
 * Claude-powered segmentation, commentary, and abridgment generation.
 *
 * Segmentation strategy:
 *  - Claude returns ONLY metadata (no transcript text) to stay within token limits.
 *  - Each segment includes a `startMarker` (first 60 chars) so we can locate it
 *    in the original text and slice out the actual transcript ourselves.
 *  - This keeps Claude's JSON output tiny (< 2K tokens) regardless of book length.
 */

import Anthropic from "@anthropic-ai/sdk";

/**
 * Extract the first JSON value (array or object) from a Claude response.
 * Handles bare JSON and markdown fenced code blocks (```json ... ```).
 */
function extractJson(text: string, arrayMode: boolean): string | null {
  // Prefer content inside a markdown code fence
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  const candidate = fenceMatch ? fenceMatch[1].trim() : text;
  const pattern = arrayMode ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
  const match = candidate.match(pattern);
  return match ? match[0] : null;
}

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }
  return new Anthropic({ apiKey });
}

/** Raw metadata Claude returns (no transcript). */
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
// Prompts
// ---------------------------------------------------------------------------

const SEGMENTATION_PROMPT = `You are segmenting a classic novel into 3–7 minute listening episodes for an audio platform.

Given the book text, identify natural episode breaks (chapter or scene boundaries).
Each episode should cover roughly 600–1,400 words (3–7 min at 180 wpm).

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

const COMMENTARY_PROMPT = `You are a literary scholar writing guided audio commentary for a classic novel episode.

Write a 60–120 second spoken commentary (130–250 words) to insert after the narration. It should:
- Briefly contextualize what just happened and why it matters
- Highlight the author's craft (themes, symbolism, character psychology)
- Connect this episode to the larger arc of the novel
- Be conversational, engaging, and accessible to a general audience
- End with a brief "what to watch for next" teaser

Write ONLY the commentary text. No labels, no markdown.`;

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
function attachTranscripts(
  text: string,
  metas: SegmentMeta[]
): EpisodeSegment[] {
  // Find each marker position in the text
  const positions: number[] = metas.map((m) => {
    // startMarker may have whitespace differences — normalise slightly
    const idx = text.indexOf(m.startMarker.slice(0, 40));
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
 * Claude returns only metadata; we extract transcripts ourselves.
 */
export async function segmentBook(
  cleanText: string,
  bookTitle: string,
  author: string
): Promise<EpisodeSegment[]> {
  const client = getClient();

  // Split into ~50,000 char chunks so each call stays well within context limits.
  // Claude's response is tiny (metadata only), so 50K input ≈ 1 API call per chunk.
  const CHUNK_SIZE = 50000;
  const chunks: string[] = [];
  for (let i = 0; i < cleanText.length; i += CHUNK_SIZE) {
    chunks.push(cleanText.slice(i, i + CHUNK_SIZE));
  }

  const allMetas: EpisodeSegment[] = [];
  let episodeOffset = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const msg = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 4096,   // metadata only — 4K is plenty for 50K input
      messages: [
        {
          role: "user",
          content: `Book: "${bookTitle}" by ${author}\nChunk ${i + 1} of ${chunks.length}:\n\n${chunk}\n\n${SEGMENTATION_PROMPT}`,
        },
      ],
    });

    const text =
      msg.content[0].type === "text" ? msg.content[0].text : "";
    const jsonStr = extractJson(text, true);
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

    // Renumber episodes to account for prior chunks
    for (const m of metas) {
      m.episodeNumber = ++episodeOffset;
    }

    // Attach transcripts for this chunk
    const withTranscripts = attachTranscripts(chunk, metas);
    allMetas.push(...withTranscripts);
  }

  return allMetas;
}

/**
 * Generate guided commentary for a single episode segment.
 */
export async function generateCommentary(
  segment: EpisodeSegment,
  bookTitle: string,
  author: string
): Promise<string> {
  const client = getClient();

  const msg = await client.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `Book: "${bookTitle}" by ${author}\nEpisode ${segment.episodeNumber}: "${segment.title}"\nChapter ref: ${segment.chapterRef}\n\nEpisode text (first 3000 chars):\n${segment.transcript.slice(0, 3000)}\n\n${COMMENTARY_PROMPT}`,
      },
    ],
  });

  return msg.content[0].type === "text" ? msg.content[0].text.trim() : "";
}

/**
 * Generate three abridgment levels for a single episode.
 */
export async function generateAbridgments(
  segment: EpisodeSegment
): Promise<AbridgmentResult> {
  const client = getClient();

  const msg = await client.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: `Episode: "${segment.title}"\n\nFull text:\n${segment.transcript}\n\n${ABRIDGMENT_PROMPT}`,
      },
    ],
  });

  const text = msg.content[0].type === "text" ? msg.content[0].text : "{}";
  const jsonStr = extractJson(text, false);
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
