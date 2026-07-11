/**
 * FFmpeg/ffprobe binary resolution.
 *
 * Serverless hosts (Vercel) ship no system ffmpeg, so we bundle static
 * binaries via `ffmpeg-static` / `ffprobe-static` and point fluent-ffmpeg at
 * them. In environments where the static binaries are unavailable (e.g. local
 * installs run with --ignore-scripts, which skips ffmpeg-static's binary
 * download), we fall back to whatever `ffmpeg`/`ffprobe` is on PATH — the
 * previous behavior.
 */

import fs from "fs";
import ffmpeg from "fluent-ffmpeg";

function resolveStatic(loader: () => string | null | undefined): string | null {
  try {
    const p = loader();
    return p && fs.existsSync(p) ? p : null;
  } catch {
    return null;
  }
}

function fallback(name: string): string {
  // In production (serverless) there is no system binary on PATH, so a
  // missing static binary means the deployment bundle is broken (check
  // outputFileTracingIncludes in next.config.js). Log loudly instead of
  // failing later with a cryptic ENOENT from deep inside fluent-ffmpeg.
  if (process.env.NODE_ENV === "production") {
    console.error(
      `[ffmpeg-paths] static ${name} binary not found in bundle — falling back to "${name}" on PATH, which does not exist on serverless hosts`
    );
  }
  return name;
}

/** Absolute path to the ffmpeg binary, or "ffmpeg" to use PATH. */
export const ffmpegBinaryPath: string =
  resolveStatic(() => require("ffmpeg-static") as string | null) ??
  fallback("ffmpeg");

/** Absolute path to the ffprobe binary, or "ffprobe" to use PATH. */
export const ffprobeBinaryPath: string =
  resolveStatic(() => (require("ffprobe-static") as { path?: string }).path) ??
  fallback("ffprobe");

// Wire fluent-ffmpeg once at module load. Passing a bare command name makes
// fluent-ffmpeg resolve it from PATH, matching its default behavior.
ffmpeg.setFfmpegPath(ffmpegBinaryPath);
ffmpeg.setFfprobePath(ffprobeBinaryPath);
