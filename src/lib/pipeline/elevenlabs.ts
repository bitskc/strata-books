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
 * Voice settings for ElevenLabs TTS — maps 1:1 to the API's voice_settings object.
 */
export interface HostVoiceSettings {
  stability: number;
  similarityBoost: number;
  style: number;
  useSpeakerBoost: boolean;
}

/** Full host record — voice settings plus the ElevenLabs voice ID. */
export interface HostRecord extends HostVoiceSettings {
  voiceId: string;
}

export const DEFAULT_HOST_VOICE_SETTINGS: HostVoiceSettings = {
  stability: 0.3,
  similarityBoost: 0.75,
  style: 0.6,
  useSpeakerBoost: true,
};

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
 * Generate speech in "host" mode: more expressive, conversational settings.
 * Used for episode intros and commentary — sounds like a person speaking
 * directly to the listener rather than narrating a story.
 */
async function generateSpeechHost(
  text: string,
  voiceId?: string,
  modelId: string = "eleven_multilingual_v2",
  settings?: HostVoiceSettings
): Promise<Buffer> {
  const apiKey = await getApiKey();
  if (!voiceId) voiceId = await getNarratorVoiceId();
  const chunks = splitTextForTTS(text);
  const { stability, similarityBoost, style, useSpeakerBoost } = settings ?? DEFAULT_HOST_VOICE_SETTINGS;

  const buffers: Buffer[] = [];
  for (let ci = 0; ci < chunks.length; ci++) {
    const chunk = chunks[ci];
    console.log(`[ElevenLabs] Host TTS chunk ${ci + 1}/${chunks.length} — ${chunk.length} chars, voice=${voiceId}`);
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
        // More expressive / conversational: higher style, lower stability
        voice_settings: {
          stability,
          similarity_boost: similarityBoost,
          style,
          use_speaker_boost: useSpeakerBoost,
        },
      }),
      signal: AbortSignal.timeout(120_000),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`ElevenLabs host TTS failed (${res.status}): ${err}`);
    }

    const arrayBuffer = await res.arrayBuffer();
    buffers.push(Buffer.from(arrayBuffer));
    console.log(`[ElevenLabs] Host TTS chunk ${ci + 1}/${chunks.length} done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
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
function estimateMp3DurationSecs(buffer: Buffer): number {
  return Math.round(buffer.length / 16000);
}

/**
 * Generate narration + commentary audio for an episode.
 * Each segment is generated separately so we can record individual durations
 * needed for Podcast 2.0 chapter markers and YouTube chapter descriptions.
 *
 * Audio structure: [intro][0.5s pause][transcript][1.5s pause][commentary]
 * - intro + commentary use host voice settings (expressive, conversational)
 * - transcript uses narrator voice settings (stable, story-reading)
 * - commentaryVoiceId (if set) is used for intro and commentary; otherwise
 *   falls back to the narrator voiceId with different ElevenLabs settings
 */
export async function generateEpisodeNarration(
  transcript: string,
  commentary: string,
  bookId: number,
  episodeId: number,
  voiceId?: string,
  introText?: string,
  commentaryVoiceId?: string,
  hostSettings?: HostVoiceSettings,
): Promise<{ narrationUrl: string; durationNarrationSecs: number; durationCommentarySecs: number; durationIntroSecs: number }> {
  const hostVoiceId = commentaryVoiceId || voiceId;
  const hasCommentary = Boolean(commentary?.trim());
  console.log(`[ElevenLabs] generateEpisodeNarration — book=${bookId} ep=${episodeId} transcript=${transcript.length}c commentary=${commentary.length}c intro=${introText?.length ?? 0}c`);

  // 1. Intro (host voice + conversational settings)
  let introBuffer: Buffer | null = null;
  if (introText && introText.trim()) {
    const t0 = Date.now();
    introBuffer = await generateSpeechHost(introText, hostVoiceId, undefined, hostSettings);
    console.log(`[ElevenLabs] intro speech done in ${((Date.now() - t0) / 1000).toFixed(1)}s — ${introBuffer.length} bytes`);
  }

  // 2. Narration (narrator voice + reading settings)
  const t1 = Date.now();
  const transcriptBuffer = await generateSpeech(transcript, voiceId);
  console.log(`[ElevenLabs] transcript speech done in ${((Date.now() - t1) / 1000).toFixed(1)}s — ${transcriptBuffer.length} bytes`);

  // 3. Commentary (host voice + conversational settings)
  let commentaryBuffer: Buffer | null = null;
  if (hasCommentary) {
    const t2 = Date.now();
    commentaryBuffer = await generateSpeechHost(commentary, hostVoiceId, undefined, hostSettings);
    console.log(`[ElevenLabs] commentary speech done in ${((Date.now() - t2) / 1000).toFixed(1)}s — ${commentaryBuffer.length} bytes`);
  } else {
    console.log("[ElevenLabs] commentary skipped (empty text)");
  }

  // Assemble: [intro?][0.5s pause][narration][1.5s pause][commentary?]
  const shortPause = introBuffer ? await generateSilenceMp3(0.5) : null;
  const longPause = commentaryBuffer ? await generateSilenceMp3(1.5) : null;

  const parts: Buffer[] = [];
  if (introBuffer) {
    parts.push(introBuffer);
    if (shortPause) parts.push(shortPause);
  }
  parts.push(transcriptBuffer);
  if (longPause) parts.push(longPause);
  if (commentaryBuffer) parts.push(commentaryBuffer);

  const fullBuffer = Buffer.concat(parts);
  console.log(`[ElevenLabs] uploading narration — ${fullBuffer.length} bytes`);
  const t3 = Date.now();
  const narrationUrl = await saveAudioFile(fullBuffer, bookId, episodeId, "narration.mp3");
  console.log(`[ElevenLabs] narration uploaded in ${((Date.now() - t3) / 1000).toFixed(1)}s → ${narrationUrl}`);

  return {
    narrationUrl,
    durationIntroSecs: introBuffer
      ? estimateMp3DurationSecs(introBuffer) + (shortPause ? estimateMp3DurationSecs(shortPause) : 0)
      : 0,
    durationNarrationSecs: estimateMp3DurationSecs(transcriptBuffer) + (longPause ? estimateMp3DurationSecs(longPause) : 0),
    durationCommentarySecs: commentaryBuffer ? estimateMp3DurationSecs(commentaryBuffer) : 0,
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
