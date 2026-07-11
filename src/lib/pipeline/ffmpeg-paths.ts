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

/** Absolute path to the ffmpeg binary, or "ffmpeg" to use PATH. */
export const ffmpegBinaryPath: string =
  resolveStatic(() => require("ffmpeg-static") as string | null) ?? "ffmpeg";

/** Absolute path to the ffprobe binary, or "ffprobe" to use PATH. */
export const ffprobeBinaryPath: string =
  resolveStatic(() => (require("ffprobe-static") as { path?: string }).path) ??
  "ffprobe";

// Wire fluent-ffmpeg once at module load. Passing a bare command name makes
// fluent-ffmpeg resolve it from PATH, matching its default behavior.
ffmpeg.setFfmpegPath(ffmpegBinaryPath);
ffmpeg.setFfprobePath(ffprobeBinaryPath);
