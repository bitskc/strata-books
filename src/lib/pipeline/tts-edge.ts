/**
 * Microsoft Edge "Read Aloud" neural voices as a free TTS provider.
 *
 * Uses the unofficial WebSocket endpoint at speech.platform.bing.com (the same
 * one the `edge-tts` Python library and `msedge-tts` npm package speak).
 * No API key required. Best-effort: on any failure the caller
 * (`synthesizeWithFallback`) retries with ElevenLabs.
 *
 * SFX/atmosphere cannot be generated with Edge — those stay on ElevenLabs.
 */

import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { SynthesisRequest, TTSDriver, TTSProvider } from "@/lib/pipeline/tts";

/** Strata voice key → Edge neural voice name. */
export const EDGE_VOICE_MAP: Record<string, string> = {
  adam: "en-US-AndrewMultilingualNeural", // warm male
  rachel: "en-US-AvaMultilingualNeural", // clear female
  bella: "en-US-AriaNeural", // soft female
};

const EDGE_VOICE_PATTERN = /^[a-z]{2}-[A-Z]{2}-\w+Neural$/;
const EDGE_MAX_CHARS = 3000;

/**
 * Resolve a Strata voice key (or raw Edge voice name) to an Edge voice name.
 * Unknown keys that match the Edge voice pattern pass through; everything else
 * defaults to `adam`'s mapping.
 */
export function resolveEdgeVoice(voice: string): string {
  if (EDGE_VOICE_MAP[voice]) return EDGE_VOICE_MAP[voice];
  if (EDGE_VOICE_PATTERN.test(voice)) return voice;
  return EDGE_VOICE_MAP.adam;
}

/**
 * Split text into ≤ EDGE_MAX_CHARS chunks on sentence boundaries.
 * Never breaks mid-word. Round-trips the full text when joined with spaces.
 */
export function chunkTextForEdge(text: string): string[] {
  if (text.length <= EDGE_MAX_CHARS) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > EDGE_MAX_CHARS) {
    let cutAt = EDGE_MAX_CHARS;
    // Find the last sentence-end punctuation within the limit
    const slice = remaining.slice(0, EDGE_MAX_CHARS);
    const sentenceEnd = slice.search(/[.!?][^.!?]*$/);
    if (sentenceEnd > 0) {
      cutAt = sentenceEnd + 1; // include the punctuation
    } else {
      // No sentence boundary — fall back to the last space before the limit
      const lastSpace = slice.lastIndexOf(" ");
      if (lastSpace > 0) cutAt = lastSpace;
    }
    chunks.push(remaining.slice(0, cutAt).trim());
    remaining = remaining.slice(cutAt).trim();
  }

  if (remaining.length > 0) chunks.push(remaining);
  return chunks;
}

/**
 * Collect a Readable stream into a Buffer.
 */
function collectStream(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => parts.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(parts)));
    stream.on("error", reject);
  });
}

export class EdgeTTSDriver implements TTSDriver {
  readonly name: TTSProvider = "edge";

  async synthesize(req: SynthesisRequest): Promise<Buffer> {
    const voiceName = resolveEdgeVoice(req.voice);
    const rate = req.pace === "sleep" ? "-15%" : "0%";
    const chunks = chunkTextForEdge(req.text);

    const buffers: Buffer[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      try {
        const tts = new MsEdgeTTS();
        await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
        const { audioStream } = tts.toStream(chunk, { rate });
        const buf = await collectStream(audioStream);
        buffers.push(buf);
        tts.close();
      } catch (err) {
        throw new Error(
          `Edge TTS chunk ${i + 1}/${chunks.length} failed: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    // MP3 frames concatenate fine at the same bitrate
    return Buffer.concat(buffers);
  }

  async synthesizeWithCues(req: SynthesisRequest): Promise<{ buffer: Buffer; cues: { text: string; durationSecs: number }[] }> {
    const voiceName = resolveEdgeVoice(req.voice);
    const rate = req.pace === "sleep" ? "-15%" : "0%";
    const chunks = chunkTextForEdge(req.text);

    // Edge outputs 96 kbps MP3 → 12 000 bytes per second
    const BYTES_PER_SEC = 12000;

    const buffers: Buffer[] = [];
    const cues: { text: string; durationSecs: number }[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      try {
        const tts = new MsEdgeTTS();
        await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
        const { audioStream } = tts.toStream(chunk, { rate });
        const buf = await collectStream(audioStream);
        buffers.push(buf);
        cues.push({ text: chunk, durationSecs: Math.max(1, Math.round(buf.length / BYTES_PER_SEC)) });
        tts.close();
      } catch (err) {
        throw new Error(
          `Edge TTS chunk ${i + 1}/${chunks.length} failed: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    return { buffer: Buffer.concat(buffers), cues };
  }
}
