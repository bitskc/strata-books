/**
 * ElevenLabs integration for TTS narration and ambient sound effects generation.
 */

import { uploadAudioBuffer } from "@/lib/storage";
import { getSetting } from "@/lib/settings";
import { generateSilenceMp3 } from "@/lib/pipeline/audio";
import { synthesizeWithFallback, synthesizeWithCuesAndFallback, type TTSProvider } from "@/lib/pipeline/tts";

const BASE_URL = "https://api.elevenlabs.io/v1";

async function getApiKey(): Promise<string> {
  const key = await getSetting("ELEVENLABS_API_KEY");
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set");
  return key;
}

const DEFAULT_VOICE_ID = "pNInz6obpgDQGcFmaJgB"; // Adam

async function getNarratorVoiceId(): Promise<string> {
  return (await getSetting("ELEVENLABS_NARRATOR_VOICE_ID")) || DEFAULT_VOICE_ID;
}

// ElevenLabs hard limit is 10,000 chars per request
const ELEVENLABS_MAX_CHARS = 9500;

/**
 * Split text into chunks ≤ ELEVENLABS_MAX_CHARS, breaking at sentence boundaries.
 */
export function splitTextForTTS(text: string): string[] {
  if (text.length <= ELEVENLABS_MAX_CHARS) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > ELEVENLABS_MAX_CHARS) {
    // Find a sentence-end punctuation before the limit
    let cutAt = ELEVENLABS_MAX_CHARS;
    const sentenceEnd = remaining.slice(0, ELEVENLABS_MAX_CHARS).search(/[.!?][^.!?]*$/);
    if (sentenceEnd > 0) {
      cutAt = sentenceEnd + 1; // include the punctuation
    }
    chunks.push(remaining.slice(0, cutAt).trim());
    remaining = remaining.slice(cutAt).trim();
  }

  if (remaining.length > 0) chunks.push(remaining);
  return chunks;
}

/**
 * Generate speech audio from text using ElevenLabs TTS.
 * Automatically handles texts longer than 9,500 chars by chunking.
 * Returns the audio as a Buffer.
 */
export async function generateSpeech(
  text: string,
  voiceId?: string,
  modelId: string = "eleven_multilingual_v2"
): Promise<Buffer> {
  const apiKey = await getApiKey();
  if (!voiceId) voiceId = await getNarratorVoiceId();
  const chunks = splitTextForTTS(text);

  const buffers: Buffer[] = [];
  for (let ci = 0; ci < chunks.length; ci++) {
    const chunk = chunks[ci];
    console.log(`[ElevenLabs] TTS chunk ${ci + 1}/${chunks.length} — ${chunk.length} chars, voice=${voiceId}`);
    const t0 = Date.now();
    const res = await fetch(`${BASE_URL}/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: chunk,
        model_id: modelId,
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.2,
          use_speaker_boost: true,
        },
      }),
      signal: AbortSignal.timeout(120_000), // 2-min hard timeout
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`ElevenLabs TTS failed (${res.status}): ${err}`);
    }

    const arrayBuffer = await res.arrayBuffer();
    buffers.push(Buffer.from(arrayBuffer));
    console.log(`[ElevenLabs] TTS chunk ${ci + 1}/${chunks.length} done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }

  return Buffer.concat(buffers);
}

/**
 * Generate ambient sound effects from a text prompt using ElevenLabs SFX API.
 * Returns the audio as a Buffer.
 */
export async function generateSoundEffect(
  prompt: string,
  durationSeconds: number = 30
): Promise<Buffer> {
  const apiKey = await getApiKey();

  console.log(`[ElevenLabs] SFX request — prompt: "${prompt.slice(0, 80)}…", duration=${Math.min(durationSeconds, 22)}s`);
  const t0 = Date.now();
  const res = await fetch(`${BASE_URL}/sound-generation`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: prompt,
      duration_seconds: Math.min(durationSeconds, 22), // API max is 22s
      prompt_influence: 0.3,
    }),
    signal: AbortSignal.timeout(60_000), // 1-min hard timeout
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`ElevenLabs SFX failed (${res.status}): ${err}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  console.log(`[ElevenLabs] SFX done in ${((Date.now() - t0) / 1000).toFixed(1)}s — ${arrayBuffer.byteLength} bytes`);
  return Buffer.from(arrayBuffer);
}

/**
 * Save an audio buffer to Supabase Storage and return the public URL.
 */
export async function saveAudioFile(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  return uploadAudioBuffer(buffer, bookId, episodeId, filename);
}

/**
 * Approximate MP3 duration in seconds from raw buffer size at 128 kbps.
 * ElevenLabs outputs 128 kbps MP3 → 16 000 bytes per second.
 */
export function estimateMp3DurationSecs(buffer: Buffer): number {
  return Math.round(buffer.length / 16000);
}

/**
 * Generate narration + commentary audio for an episode.
 * Each segment is generated separately so we can record individual durations
 * needed for Podcast 2.0 chapter markers and YouTube chapter descriptions.
 * The two buffers are concatenated into a single narration.mp3 file.
 */
export async function generateEpisodeNarration(
  transcript: string,
  commentary: string,
  bookId: number,
  episodeId: number,
  voiceId?: string
): Promise<{ narrationUrl: string; durationNarrationSecs: number; durationCommentarySecs: number; ttsProvider: TTSProvider; transcriptCues: { startSec: number; text: string }[] }> {
  console.log(`[TTS] generateEpisodeNarration — book=${bookId} ep=${episodeId} transcript=${transcript.length}c commentary=${commentary.length}c`);
  // Generate sequentially to stay within provider rate limits
  // Use synthesizeWithCuesAndFallback for transcript to get per-chunk cues
  const t0 = Date.now();
  const transcriptResult = await synthesizeWithCuesAndFallback({ text: transcript, voice: voiceId ?? "adam" });
  console.log(`[TTS] transcript speech done in ${((Date.now() - t0) / 1000).toFixed(1)}s — ${transcriptResult.buffer.length} bytes (provider: ${transcriptResult.provider}), ${transcriptResult.cues.length} cues`);

  const t1 = Date.now();
  const commentaryResult = await synthesizeWithFallback({ text: commentary, voice: voiceId ?? "adam" });
  console.log(`[TTS] commentary speech done in ${((Date.now() - t1) / 1000).toFixed(1)}s — ${commentaryResult.buffer.length} bytes (provider: ${commentaryResult.provider})`);

  // Insert 1.5 seconds of silence between narration and commentary
  const silenceBuffer = await generateSilenceMp3(1.5);

  const fullBuffer = Buffer.concat([transcriptResult.buffer, silenceBuffer, commentaryResult.buffer]);
  console.log(`[TTS] uploading narration — ${fullBuffer.length} bytes`);
  const t2 = Date.now();
  const narrationUrl = await saveAudioFile(fullBuffer, bookId, episodeId, "narration.mp3");
  console.log(`[TTS] narration uploaded in ${((Date.now() - t2) / 1000).toFixed(1)}s → ${narrationUrl}`);

  return {
    narrationUrl,
    durationNarrationSecs: estimateMp3DurationSecs(transcriptResult.buffer),
    durationCommentarySecs: estimateMp3DurationSecs(commentaryResult.buffer),
    ttsProvider: transcriptResult.provider,
    transcriptCues: transcriptResult.cues,
  };
}

/**
 * Generate ambient atmosphere audio for an episode.
 */
export async function generateEpisodeAtmosphere(
  atmospherePrompt: string,
  bookId: number,
  episodeId: number
): Promise<{ atmosphereUrl: string }> {
  console.log(`[ElevenLabs] generateEpisodeAtmosphere — book=${bookId} ep=${episodeId}`);
  const t0 = Date.now();
  const buffer = await generateSoundEffect(atmospherePrompt, 22);
  console.log(`[ElevenLabs] atmosphere SFX done in ${((Date.now() - t0) / 1000).toFixed(1)}s, uploading…`);
  const t1 = Date.now();
  const atmosphereUrl = await saveAudioFile(
    buffer,
    bookId,
    episodeId,
    "atmosphere.mp3"
  );
  console.log(`[ElevenLabs] atmosphere uploaded in ${((Date.now() - t1) / 1000).toFixed(1)}s → ${atmosphereUrl}`);
  return { atmosphereUrl };
}
