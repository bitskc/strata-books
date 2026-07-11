/**
 * Audio assembly using FFmpeg (via fluent-ffmpeg).
 *
 * Files are written to an OS temp directory, mixed, uploaded to
 * Supabase Storage, then the temp files are cleaned up.
 */

import ffmpeg from "fluent-ffmpeg";
import { ffmpegBinaryPath } from "./ffmpeg-paths";
import { spawnSync } from "child_process";
import path from "path";
import fs from "fs";
import os from "os";
import { uploadAudioFile } from "@/lib/storage";
import { materializeToTempFile } from "@/lib/storage/materialize";

/**
 * Mix narration and atmosphere audio files into a pre-mixed full episode file.
 * The atmosphere is looped if shorter than the narration, at 15% volume.
 * Supports multiple atmosphere clips with crossfade between them.
 *
 * Inputs are storage keys/paths (or external URLs); they are materialized to
 * local temp files so FFmpeg can read them regardless of storage driver.
 * Returns the storage object key of the mixed file.
 */
export async function mixEpisodeAudio(
  narrationUrl: string,
  atmosphereUrl: string | string[],
  bookId: number,
  episodeId: number,
  atmosphereVolume: number = 0.15
): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "strata-mix-"));
  const outputPath = path.join(tmpDir, "full.mp3");

  const narration = await materializeToTempFile(narrationUrl);
  const atmosphereUrls = Array.isArray(atmosphereUrl) ? atmosphereUrl : [atmosphereUrl];
  const atmospheres = await Promise.all(atmosphereUrls.map((url) => materializeToTempFile(url)));

  try {
    const filterGraph = buildMixFilterGraph(atmospheres.length, atmosphereVolume);

    await new Promise<void>((resolve, reject) => {
      const cmd = ffmpeg().input(narration.path);
      for (const atmos of atmospheres) {
        cmd.input(atmos.path);
      }
      cmd
        .complexFilter(filterGraph)
        .outputOptions(["-map [out]", "-codec:a libmp3lame", "-b:a 128k"])
        .output(outputPath)
        .on("end", () => resolve())
        .on("error", (err: Error) => reject(err))
        .run();
    });

    // Upload to storage (uploadAudioFile deletes the local file after upload)
    // and return the durable object key.
    const key = await uploadAudioFile(outputPath, bookId, episodeId, "full.mp3");

    return key;
  } finally {
    narration.cleanup();
    atmospheres.forEach((a) => a.cleanup());
    // Always clean up temp dir, even on ffmpeg or upload failure
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Non-fatal
    }
  }
}

/**
 * Build the FFmpeg complex filter graph for mixing narration with N atmosphere
 * clips. Single atmosphere: loop + volume + amix. Multiple atmospheres:
 * loop each, crossfade between them, then volume + amix with narration.
 *
 * Exported for testing.
 */
export function buildMixFilterGraph(atmosphereCount: number, volume: number): string[] {
  if (atmosphereCount <= 1) {
    // Single atmosphere — original behavior
    return [
      `[1:a]aloop=loop=-1:size=2e+09[looped]`,
      `[looped]volume=${volume}[quiet_atmos]`,
      `[0:a][quiet_atmos]amix=inputs=2:duration=shortest:dropout_transition=2[out]`,
    ];
  }

  // Multiple atmospheres — loop each, crossfade chain, then volume + amix
  const filters: string[] = [];

  // Loop each atmosphere input (inputs 1..N, narration is input 0)
  for (let i = 0; i < atmosphereCount; i++) {
    filters.push(`[${i + 1}:a]aloop=loop=-1:size=2e+09[loop${i}]`);
  }

  // Crossfade chain: loop0 → cf0 → cf1 → ... → atmos_chain
  // Use acrossfade with 3s crossfade duration
  filters.push(`[loop0][loop1]acrossfade=d=3[cross0]`);
  for (let i = 1; i < atmosphereCount - 1; i++) {
    filters.push(`[cross${i - 1}][loop${i + 1}]acrossfade=d=3[cross${i}]`);
  }

  // Last crossfade output → volume → amix with narration
  const lastCrossLabel = `cross${atmosphereCount - 2}`;
  filters.push(`[${lastCrossLabel}]volume=${volume}[quiet_atmos]`);
  filters.push(`[0:a][quiet_atmos]amix=inputs=2:duration=shortest:dropout_transition=2[out]`);

  return filters;
}

/**
 * Get the duration of an audio file in seconds using ffprobe.
 * Accepts a storage key/path or external URL; materializes as needed.
 */
export async function getAudioDuration(audioSource: string): Promise<number> {
  const materialized = await materializeToTempFile(audioSource);
  try {
    return await new Promise<number>((resolve, reject) => {
      ffmpeg.ffprobe(materialized.path, (err, metadata) => {
        if (err) return reject(err);
        resolve(Math.round(metadata.format.duration || 0));
      });
    });
  } finally {
    materialized.cleanup();
  }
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
      ffmpegBinaryPath,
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

