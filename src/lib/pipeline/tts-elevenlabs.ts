/**
 * ElevenLabs TTS driver — thin adapter around the existing synthesis code in
 * `src/lib/pipeline/elevenlabs.ts`. Does not duplicate logic; imports and
 * delegates. Maps Strata voice keys via `VOICE_OPTIONS`/`getVoiceByKey`.
 */

import { generateSpeech } from "@/lib/pipeline/elevenlabs";
import { getVoiceByKey, type PreferredVoice } from "@/lib/voice-options";
import type { SynthesisRequest, TTSDriver, TTSProvider } from "@/lib/pipeline/tts";

export class ElevenLabsTTSDriver implements TTSDriver {
  readonly name: TTSProvider = "elevenlabs";

  async synthesize(req: SynthesisRequest): Promise<Buffer> {
    // Map Strata voice key → ElevenLabs voice id; pass raw ids through.
    const voiceOption = getVoiceByKey(req.voice as PreferredVoice);
    const voiceId = voiceOption.elevenLabsVoiceId;

    // pace: "sleep" maps to slower speech — ElevenLabs doesn't have a direct
    // speed param in generateSpeech, but the voice_settings stability is already
    // tuned there. The pace mapping is a no-op for now; the Edge driver handles
    // it via prosody rate.
    return generateSpeech(req.text, voiceId);
  }
}
