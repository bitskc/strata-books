/**
 * ElevenLabs TTS driver — thin adapter around the existing synthesis code in
 * `src/lib/pipeline/elevenlabs.ts`. Does not duplicate logic; imports and
 * delegates. Maps Strata voice keys via `VOICE_OPTIONS`/`getVoiceByKey`.
 */

import { generateSpeech, splitTextForTTS, estimateMp3DurationSecs } from "@/lib/pipeline/elevenlabs";
import { getVoiceByKey, VOICE_OPTIONS, type PreferredVoice } from "@/lib/voice-options";
import type { SynthesisRequest, TTSDriver, TTSProvider } from "@/lib/pipeline/tts";

/** Strata key → ElevenLabs id; a raw 20-char ElevenLabs voice id passes through. */
export function resolveElevenLabsVoiceId(voice: string): string {
  if (VOICE_OPTIONS.some((v) => v.key === voice)) return getVoiceByKey(voice as PreferredVoice).elevenLabsVoiceId;
  if (/^[A-Za-z0-9]{20}$/.test(voice)) return voice;
  return getVoiceByKey(voice as PreferredVoice).elevenLabsVoiceId;
}

export class ElevenLabsTTSDriver implements TTSDriver {
  readonly name: TTSProvider = "elevenlabs";

  async synthesize(req: SynthesisRequest): Promise<Buffer> {
    // Map Strata voice key → ElevenLabs voice id; pass raw ids through.
    const voiceId = resolveElevenLabsVoiceId(req.voice);

    // pace: "sleep" maps to slower speech — ElevenLabs doesn't have a direct
    // speed param in generateSpeech, but the voice_settings stability is already
    // tuned there. The pace mapping is a no-op for now; the Edge driver handles
    // it via prosody rate.
    return generateSpeech(req.text, voiceId);
  }

  async synthesizeWithCues(req: SynthesisRequest): Promise<{ buffer: Buffer; cues: { text: string; durationSecs: number }[] }> {
    const voiceId = resolveElevenLabsVoiceId(req.voice);
    const chunks = splitTextForTTS(req.text);

    const buffers: Buffer[] = [];
    const cues: { text: string; durationSecs: number }[] = [];
    for (const chunk of chunks) {
      const buf = await generateSpeech(chunk, voiceId);
      buffers.push(buf);
      cues.push({ text: chunk, durationSecs: estimateMp3DurationSecs(buf) });
    }

    return { buffer: Buffer.concat(buffers), cues };
  }
}
