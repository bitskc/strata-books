import { spawn } from "child_process";
import { ffmpegBinaryPath } from "@/lib/pipeline/ffmpeg-paths";

/**
 * Transcode audio bytes to 128 kbps mono CBR MP3 via ffmpeg (stdin → stdout).
 * CBR keeps `bytes / 16000` an accurate duration, which the pipeline's
 * duration estimates and cue offsets rely on.
 *
 * @param inputArgs ffmpeg input format flags, e.g. ["-f", "mp3"] or
 *                  ["-f", "s16le", "-ar", "24000", "-ac", "1"].
 */
export function transcodeToMp3(bytes: Buffer, inputArgs: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      ffmpegBinaryPath,
      ["-hide_banner", "-loglevel", "error", ...inputArgs, "-i", "pipe:0", "-codec:a", "libmp3lame", "-b:a", "128k", "-ac", "1", "-f", "mp3", "pipe:1"],
      { stdio: ["pipe", "pipe", "pipe"] }
    );
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    proc.stdout.on("data", (d: Buffer) => out.push(d));
    proc.stderr.on("data", (d: Buffer) => err.push(d));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0 && out.length) return resolve(Buffer.concat(out));
      reject(new Error(`ffmpeg transcode failed (exit ${code}): ${Buffer.concat(err).toString().slice(-300)}`));
    });
    proc.stdin.on("error", () => {
      /* ffmpeg exited early; the close handler reports it */
    });
    proc.stdin.end(bytes);
  });
}
