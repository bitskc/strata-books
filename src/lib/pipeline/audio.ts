/**
 * Audio assembly using FFmpeg (via fluent-ffmpeg).
 * Replaces pydub for the Node.js environment.
 *
 * Produces:
 *   - full.mp3    : narration + atmosphere mixed (atmosphere at 15% volume) — free tier
 *   - separate narration.mp3 + atmosphere.mp3 stored individually — pro tier
 */

import ffmpeg from "fluent-ffmpeg";
import path from "path";
import fs from "fs";

/**
 * Mix narration and atmosphere audio files into a pre-mixed full episode file.
 * The atmosphere is looped if shorter than the narration, at 15% volume.
 *
 * Returns the public URL path of the mixed file.
 */
export async function mixEpisodeAudio(
  narrationPath: string,
  atmospherePath: string,
  bookId: number,
  episodeId: number,
  atmosphereVolume: number = 0.15
): Promise<string> {
  const absNarration = path.join(process.cwd(), "public", narrationPath);
  const absAtmosphere = path.join(process.cwd(), "public", atmospherePath);

  const outputDir = path.join(
    process.cwd(),
    "public",
    "audio",
    `book-${bookId}`,
    `episode-${episodeId}`
  );
  fs.mkdirSync(outputDir, { recursive: true });

  const outputPath = path.join(outputDir, "full.mp3");
  const publicUrl = `/audio/book-${bookId}/episode-${episodeId}/full.mp3`;

  await new Promise<void>((resolve, reject) => {
    ffmpeg()
      .input(absNarration)
      .input(absAtmosphere)
      .complexFilter([
        // Loop atmosphere to match narration length, then reduce volume
        `[1:a]aloop=loop=-1:size=2e+09[looped]`,
        `[looped]volume=${atmosphereVolume}[quiet_atmos]`,
        // Mix narration + quiet atmosphere; shortest= stops when narration ends
        `[0:a][quiet_atmos]amix=inputs=2:duration=shortest:dropout_transition=2[out]`,
      ])
      .outputOptions(["-map [out]", "-codec:a libmp3lame", "-b:a 128k"])
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err: Error) => reject(err))
      .run();
  });

  return publicUrl;
}

/**
 * Get the duration of an audio file in seconds using ffprobe.
 */
export async function getAudioDuration(audioPath: string): Promise<number> {
  const absPath = path.join(process.cwd(), "public", audioPath);
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(absPath, (err, metadata) => {
      if (err) return reject(err);
      resolve(Math.round(metadata.format.duration || 0));
    });
  });
}
