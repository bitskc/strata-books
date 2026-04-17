/**
 * Audio assembly using FFmpeg (via fluent-ffmpeg).
 *
 * Files are written to an OS temp directory, mixed, uploaded to
 * Supabase Storage, then the temp files are cleaned up.
 */

import ffmpeg from "fluent-ffmpeg";
import { spawnSync } from "child_process";
import path from "path";
import fs from "fs";
import os from "os";
import { uploadAudioFile } from "@/lib/storage";

/**
 * Mix narration and atmosphere audio files into a pre-mixed full episode file.
 * The atmosphere is looped if shorter than the narration, at 15% volume.
 *
 * Accepts Supabase Storage public URLs or local absolute paths for inputs.
 * Returns the Supabase Storage public URL of the mixed file.
 */
export async function mixEpisodeAudio(
  narrationUrl: string,
  atmosphereUrl: string,
  bookId: number,
  episodeId: number,
  atmosphereVolume: number = 0.15
): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "strata-mix-"));
  const outputPath = path.join(tmpDir, "full.mp3");

  try {
    await new Promise<void>((resolve, reject) => {
      ffmpeg()
        .input(narrationUrl)
        .input(atmosphereUrl)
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

    // Upload to Supabase Storage (uploadAudioFile deletes the local file after upload)
    const publicUrl = await uploadAudioFile(outputPath, bookId, episodeId, "full.mp3");

    return publicUrl;
  } finally {
    // Always clean up temp dir, even on ffmpeg or upload failure
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Non-fatal
    }
  }
}

/**
 * Get the duration of an audio file in seconds using ffprobe.
 * Accepts a URL (Supabase Storage) or local absolute path.
 */
export async function getAudioDuration(audioSource: string): Promise<number> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(audioSource, (err, metadata) => {
      if (err) return reject(err);
      resolve(Math.round(metadata.format.duration || 0));
    });
  });
}

/**
 * Generate a silent MP3 buffer of the given duration in seconds.
 * Uses ffmpeg's lavfi/anullsrc filter via direct process spawn (fluent-ffmpeg
 * does not reliably pass -f lavfi as a pre-input flag on all platforms).
 */
export async function generateSilenceMp3(durationSecs: number): Promise<Buffer> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "strata-silence-"));
  const outputPath = path.join(tmpDir, "silence.mp3");

  try {
    const result = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-f", "lavfi",
        "-i", `anullsrc=r=44100:cl=mono`,
        "-t", String(durationSecs),
        "-codec:a", "libmp3lame",
        "-b:a", "128k",
        outputPath,
      ],
      { timeout: 30_000 }
    );

    if (result.status !== 0) {
      const stderr = result.stderr?.toString() ?? "";
      throw new Error(`ffmpeg silence generation failed (exit ${result.status}): ${stderr.slice(-300)}`);
    }

    return fs.readFileSync(outputPath);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Non-fatal
    }
  }
}

