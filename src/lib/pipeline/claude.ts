/**
 * Claude-powered segmentation, commentary, and abridgment generation.
 * Uses @anthropic-ai/sdk with claude-3-5-haiku for speed/cost on segmentation
 * and claude-3-5-sonnet for commentary quality.
 */

import Anthropic from "@anthropic-ai/sdk";

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }
  return new Anthropic({ apiKey });
}

export interface EpisodeSegment {
  episodeNumber: number;
  title: string;
  chapterRef: string;
  transcript: string;
  sceneMood: string;
  atmospherePrompt: string;
  segmentType: string;
  mustRead: boolean;
  characters: string[];
  mostQuotedPassages: string[];
}

export interface CommentaryResult {
  commentary: string;
}

export interface AbridgmentResult {
  standard: string;
  essentials: string;
  highlights: string;
}

const SEGMENTATION_PROMPT = `You are segmenting a classic novel into 3–7 minute listening episodes for an audio platform.

Given the book text below, split it into episodes. Each episode should:
- Cover 600–1400 words of narrative (3–7 min at 180 wpm)
- Align with natural chapter or section breaks when possible
- Have a compelling descriptive title (not just "Chapter X")

For each episode, output a JSON object with these fields:
- episodeNumber: integer starting at 1
- title: string — compelling episode title
- chapterRef: string — chapter/section reference (e.g. "Book 1, Chapter 3")
- transcript: string — the full text of this episode segment
- sceneMood: string — one of: tense, reflective, joyful, tragic, mysterious, comedic, philosophical, dramatic
- atmospherePrompt: string — a specific sound design prompt for generating ambient audio (e.g. "Quiet monastery chapel at dawn, distant bells, candlelight crackling, stone acoustics")
- segmentType: string — one of: exposition, dialogue_heavy, action, introspective, climax
- mustRead: boolean — true if this is a pivotal scene readers should not skip
- characters: array of character names present in this segment
- mostQuotedPassages: array of 1-3 most memorable quotes (exact text, under 50 words each)

Return ONLY a valid JSON array of episode objects. No markdown, no explanation.`;

const COMMENTARY_PROMPT = `You are a literary scholar writing guided audio commentary for a classic novel episode.

Write a 60–120 second spoken commentary (130–250 words) to be inserted after the episode narration. The commentary should:
- Briefly contextualize what just happened and why it matters
- Highlight the author's craft (themes, symbolism, character psychology)
- Connect this episode to the larger arc of the novel
- Be conversational, engaging, and accessible to a general audience
- End with a brief "what to watch for next" teaser

Write ONLY the commentary text itself. No labels, no markdown.`;

const ABRIDGMENT_PROMPT = `You are creating abridged versions of a novel episode for listeners with different time constraints.

Given the full episode text, create three shorter versions:

1. STANDARD (60–70% of original): Remove repetition and minor details but keep all plot points and key dialogue.
2. ESSENTIALS (35–45% of original): Keep only the critical scenes, key character moments, and plot-essential dialogue.  
3. HIGHLIGHTS (15–20% of original): The absolute most important moment(s) from this episode — like a "previously on" recap.

Return ONLY valid JSON with keys: "standard", "essentials", "highlights". Each value is the abridged text as a string.`;

/**
 * Segment the full book text into episodes.
 * For very long books, we process in chunks.
 */
export async function segmentBook(
  cleanText: string,
  bookTitle: string,
  author: string
): Promise<EpisodeSegment[]> {
  const client = getClient();

  // Split into ~15,000 char chunks (≈ 10–12 chapters per call)
  const CHUNK_SIZE = 15000;
  const chunks: string[] = [];
  for (let i = 0; i < cleanText.length; i += CHUNK_SIZE) {
    chunks.push(cleanText.slice(i, i + CHUNK_SIZE));
  }

  const allSegments: EpisodeSegment[] = [];
  let episodeOffset = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const msg = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 8192,
      messages: [
        {
          role: "user",
          content: `Book: "${bookTitle}" by ${author}\nChunk ${i + 1} of ${chunks.length}:\n\n${chunk}\n\n${SEGMENTATION_PROMPT}`,
        },
      ],
    });

    const text =
      msg.content[0].type === "text" ? msg.content[0].text : "";
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.error(`Segmentation chunk ${i + 1}: no JSON array found`);
      continue;
    }

    const segments: EpisodeSegment[] = JSON.parse(jsonMatch[0]);
    // Renumber episodes to account for offset
    for (const seg of segments) {
      seg.episodeNumber = ++episodeOffset;
    }
    allSegments.push(...segments);
  }

  return allSegments;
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
        content: `Book: "${bookTitle}" by ${author}\nEpisode ${segment.episodeNumber}: "${segment.title}"\nChapter ref: ${segment.chapterRef}\n\nEpisode text:\n${segment.transcript.slice(0, 3000)}\n\n${COMMENTARY_PROMPT}`,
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
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      standard: segment.transcript,
      essentials: segment.transcript.slice(0, Math.floor(segment.transcript.length * 0.4)),
      highlights: segment.transcript.slice(0, Math.floor(segment.transcript.length * 0.18)),
    };
  }

  return JSON.parse(jsonMatch[0]) as AbridgmentResult;
}
