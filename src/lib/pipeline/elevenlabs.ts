/**
 * ElevenLabs integration for TTS narration and ambient sound effects generation.
 */

import { uploadAudioBuffer } from "@/lib/storage";
import { getSetting } from "@/lib/settings";
import { generateSilenceMp3 } from "@/lib/pipeline/audio";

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
function splitTextForTTS(text: string): string[] {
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
  for (const chunk of chunks) {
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
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`ElevenLabs TTS failed (${res.status}): ${err}`);
    }

    const arrayBuffer = await res.arrayBuffer();
    buffers.push(Buffer.from(arrayBuffer));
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
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`ElevenLabs SFX failed (${res.status}): ${err}`);
  }

  const arrayBuffer = await res.arrayBuffer();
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
function estimateMp3DurationSecs(buffer: Buffer): number {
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
): Promise<{ narrationUrl: string; durationNarrationSecs: number; durationCommentarySecs: number }> {
  // Generate sequentially to stay within ElevenLabs rate limits
  const transcriptBuffer = await generateSpeech(transcript, voiceId);
  const commentaryBuffer = await generateSpeech(commentary, voiceId);

  // Insert 1.5 seconds of silence between narration and commentary
  const silenceBuffer = await generateSilenceMp3(1.5);

  const fullBuffer = Buffer.concat([transcriptBuffer, silenceBuffer, commentaryBuffer]);
  const narrationUrl = await saveAudioFile(fullBuffer, bookId, episodeId, "narration.mp3");

  return {
    narrationUrl,
    durationNarrationSecs: estimateMp3DurationSecs(transcriptBuffer),
    durationCommentarySecs: estimateMp3DurationSecs(commentaryBuffer),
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
  const buffer = await generateSoundEffect(atmospherePrompt, 22);
  const atmosphereUrl = await saveAudioFile(
    buffer,
    bookId,
    episodeId,
    "atmosphere.mp3"
  );

  return { atmosphereUrl };
}
