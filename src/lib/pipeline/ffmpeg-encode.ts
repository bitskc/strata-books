import { spawn } from "child_process";
import { ffmpegBinaryPath } from "@/lib/pipeline/ffmpeg-paths";

/**
 * Transcode audio bytes to 128 kbps mono CBR MP3 via ffmpeg (stdin → stdout).
 * CBR keeps `bytes / 16000` an accurate duration, which the pipeline's
 * duration estimates and cue offsets rely on.
 *
 * @param inputArgs ffmpeg input format flags, e.g. ["-f", "mp3"] or
 *                  ["-f", "s16le", "-ar", "24000", "-ac", "1"].
 * @param filterArgs optional output filter flags, e.g. ["-af", "loudnorm=…"].
 */
export function transcodeToMp3(bytes: Buffer, inputArgs: string[], filterArgs: string[] = []): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      ffmpegBinaryPath,
      ["-hide_banner", "-loglevel", "error", ...inputArgs, "-i", "pipe:0", ...filterArgs, "-codec:a", "libmp3lame", "-b:a", "128k", "-ac", "1", "-f", "mp3", "pipe:1"],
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

/** Target loudness for multi-voice episodes so every voice sits at the same level. */
export const LOUDNORM_FILTER = "loudnorm=I=-19:TP=-2:LRA=11,aresample=24000"; // loudnorm upsamples; pin the rate so chunks concatenate consistently

/**
 * Loudness-normalize an MP3 chunk (re-encoded to 128 kbps mono CBR). Level
 * matching is best-effort: if ffmpeg can't process the chunk (e.g. digital
 * silence makes loudnorm emit NaN and the encoder asserts) the original bytes
 * are returned rather than failing the whole episode.
 */
export async function normalizeLoudness(mp3: Buffer): Promise<Buffer> {
  try {
    return await transcodeToMp3(mp3, ["-f", "mp3"], ["-af", LOUDNORM_FILTER]);
  } catch (err) {
    console.warn("[Loudness] normalization skipped:", err instanceof Error ? err.message : err);
    return mp3;
  }
}
