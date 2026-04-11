/**
 * ElevenLabs integration for TTS narration and ambient sound effects generation.
 */

import fs from "fs";
import path from "path";

const BASE_URL = "https://api.elevenlabs.io/v1";

function getApiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set");
  return key;
}

// Default voice IDs — these can be configured via env
const NARRATOR_VOICE_ID =
  process.env.ELEVENLABS_NARRATOR_VOICE_ID || "pNInz6obpgDQGcFmaJgB"; // Adam

/**
 * Generate speech audio from text using ElevenLabs TTS.
 * Returns the audio as a Buffer.
 */
export async function generateSpeech(
  text: string,
  voiceId: string = NARRATOR_VOICE_ID,
  modelId: string = "eleven_multilingual_v2"
): Promise<Buffer> {
  const apiKey = getApiKey();

  const res = await fetch(`${BASE_URL}/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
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
  return Buffer.from(arrayBuffer);
}

/**
 * Generate ambient sound effects from a text prompt using ElevenLabs SFX API.
 * Returns the audio as a Buffer.
 */
export async function generateSoundEffect(
  prompt: string,
  durationSeconds: number = 30
): Promise<Buffer> {
  const apiKey = getApiKey();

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
 * Save an audio buffer to the public directory and return the public URL path.
 */
export function saveAudioFile(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string
): string {
  const dir = path.join(
    process.cwd(),
    "public",
    "audio",
    `book-${bookId}`,
    `episode-${episodeId}`
  );
  fs.mkdirSync(dir, { recursive: true });

  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, buffer);

  return `/audio/book-${bookId}/episode-${episodeId}/${filename}`;
}

/**
 * Generate narration + commentary audio for an episode.
 * Combines the transcript text and commentary into a single narration file.
 */
export async function generateEpisodeNarration(
  transcript: string,
  commentary: string,
  bookId: number,
  episodeId: number
): Promise<{ narrationUrl: string }> {
  // Combine transcript + pause + commentary
  const fullText = `${transcript}\n\n[pause]\n\n${commentary}`;

  const buffer = await generateSpeech(fullText);
  const narrationUrl = saveAudioFile(
    buffer,
    bookId,
    episodeId,
    "narration.mp3"
  );

  return { narrationUrl };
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
  const atmosphereUrl = saveAudioFile(
    buffer,
    bookId,
    episodeId,
    "atmosphere.mp3"
  );

  return { atmosphereUrl };
}
