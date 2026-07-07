/**
 * TTS driver abstraction.
 *
 * Narration/commentary/intro speech can be produced by either ElevenLabs
 * (premium, multi-voice, SFX) or Microsoft Edge "Read Aloud" neural voices
 * (free, unofficial endpoint). The active provider is chosen per deployment
 * via the `TTS_PROVIDER` setting (admin-settable) or env var, defaulting to
 * ElevenLabs. `synthesizeWithFallback` tries the resolved provider and, if it
 * is Edge and throws, retries once with ElevenLabs — the safety net in
 * production since the Edge endpoint is unofficial.
 *
 * SFX/atmosphere generation is ALWAYS ElevenLabs (Edge cannot do sound effects)
 * and is NOT routed through this abstraction.
 */

import { getSetting } from "@/lib/settings";
import { ElevenLabsTTSDriver } from "@/lib/pipeline/tts-elevenlabs";
import { EdgeTTSDriver } from "@/lib/pipeline/tts-edge";

export type TTSProvider = "elevenlabs" | "edge";

export interface SynthesisRequest {
  text: string;
  /** Strata voice key ("adam" | "rachel" | "bella") or a raw provider voice id. */
  voice: string;
  /** wpm-ish control; map to ElevenLabs stability/speed or Edge rate="-15%" etc. */
  pace?: "sleep" | "normal";
}

export interface TTSDriver {
  readonly name: TTSProvider;
  synthesize(req: SynthesisRequest): Promise<Buffer>; // MP3 bytes
  /**
   * Synthesize and return per-chunk cues for interactive transcripts.
   * Each cue has the chunk text and its estimated duration in seconds.
   */
  synthesizeWithCues(req: SynthesisRequest): Promise<{ buffer: Buffer; cues: { text: string; durationSecs: number }[] }>;
}

/**
 * Resolve the active TTS provider.
 * Order: DB setting `TTS_PROVIDER` → `process.env.TTS_PROVIDER` → `"elevenlabs"`.
 */
export async function resolveTTSProvider(): Promise<TTSProvider> {
  const raw = (await getSetting("TTS_PROVIDER")) || process.env.TTS_PROVIDER || "elevenlabs";
  return raw === "edge" ? "edge" : "elevenlabs";
}

/**
 * Instantiate the driver for a given provider.
 */
export async function getTTS(provider?: TTSProvider): Promise<TTSDriver> {
  const p = provider ?? (await resolveTTSProvider());
  if (p === "edge") return new EdgeTTSDriver();
  return new ElevenLabsTTSDriver();
}

/**
 * Synthesize speech via the resolved provider, with automatic fallback to
 * ElevenLabs if Edge fails. Returns the buffer and which provider actually
 * produced the audio.
 */
export async function synthesizeWithFallback(
  req: SynthesisRequest,
  drivers?: { edge: TTSDriver; elevenlabs: TTSDriver }
): Promise<{ buffer: Buffer; provider: TTSProvider }> {
  const provider = await resolveTTSProvider();

  // Test-only injection of mock drivers
  const edge = drivers?.edge ?? new EdgeTTSDriver();
  const elevenlabs = drivers?.elevenlabs ?? new ElevenLabsTTSDriver();

  const primary = provider === "edge" ? edge : elevenlabs;

  try {
    const buffer = await primary.synthesize(req);
    return { buffer, provider };
  } catch (err) {
    if (provider === "edge") {
      console.error("[TTS] Edge synthesis failed, falling back to ElevenLabs:", err instanceof Error ? err.message : err);
      const buffer = await elevenlabs.synthesize(req);
      return { buffer, provider: "elevenlabs" };
    }
    throw err;
  }
}

/**
 * Like `synthesizeWithFallback` but also returns per-chunk transcript cues
 * (`[{startSec, text}]`) for the interactive transcript feature.
 */
export async function synthesizeWithCuesAndFallback(
  req: SynthesisRequest,
  drivers?: { edge: TTSDriver; elevenlabs: TTSDriver }
): Promise<{ buffer: Buffer; provider: TTSProvider; cues: { startSec: number; text: string }[] }> {
  const provider = await resolveTTSProvider();
  const edge = drivers?.edge ?? new EdgeTTSDriver();
  const elevenlabs = drivers?.elevenlabs ?? new ElevenLabsTTSDriver();
  const primary = provider === "edge" ? edge : elevenlabs;

  try {
    const { buffer, cues: chunkCues } = await primary.synthesizeWithCues(req);
    // Build cumulative start offsets
    let acc = 0;
    const cues = chunkCues.map((c) => {
      const cue = { startSec: Math.round(acc), text: c.text };
      acc += c.durationSecs;
      return cue;
    });
    return { buffer, provider, cues };
  } catch (err) {
    if (provider === "edge") {
      console.error("[TTS] Edge synthesis (with cues) failed, falling back to ElevenLabs:", err instanceof Error ? err.message : err);
      const { buffer, cues: chunkCues } = await elevenlabs.synthesizeWithCues(req);
      let acc = 0;
      const cues = chunkCues.map((c) => {
        const cue = { startSec: Math.round(acc), text: c.text };
        acc += c.durationSecs;
        return cue;
      });
      return { buffer, provider: "elevenlabs", cues };
    }
    throw err;
  }
}
