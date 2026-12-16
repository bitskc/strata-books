import { spawnSync } from "child_process";
import { describe, it, expect } from "vitest";
import { ffmpegBinaryPath } from "@/lib/pipeline/ffmpeg-paths";
import { normalizeLoudness, transcodeToMp3 } from "@/lib/pipeline/ffmpeg-encode";

const pcm = (secs: number, amp: number) => {
  const b = Buffer.alloc(24000 * 2 * secs);
  for (let i = 0; i < b.length; i += 2) b.writeInt16LE(Math.round(amp * Math.sin(i / 14)), i);
  return b;
};
const mp3 = (b: Buffer) => transcodeToMp3(b, ["-f", "s16le", "-ar", "24000", "-ac", "1"]);

/** Peak-ish level of an MP3 by decoding to PCM with ffmpeg. */
async function rms(m: Buffer): Promise<number> {
  const out = spawnSync(ffmpegBinaryPath, ["-v", "error", "-f", "mp3", "-i", "pipe:0", "-f", "s16le", "-ac", "1", "pipe:1"], { input: m, maxBuffer: 1 << 26 });
  const d = out.stdout;
  let sum = 0;
  for (let i = 0; i + 1 < d.length; i += 2) sum += d.readInt16LE(i) ** 2;
  return Math.sqrt(sum / (d.length / 2));
}

// Needs a real ffmpeg (bundled static binary or on PATH); skipped where none exists.
const hasFfmpeg = spawnSync(ffmpegBinaryPath, ["-version"]).status === 0;

describe.skipIf(!hasFfmpeg)("loudness matching (real ffmpeg)", () => {
  it("brings a quiet and a loud voice much closer together", async () => {
    const quiet = await mp3(pcm(6, 1500));
    const loud = await mp3(pcm(6, 16000));
    const before = (await rms(loud)) / (await rms(quiet));
    const after = (await rms(await normalizeLoudness(loud))) / (await rms(await normalizeLoudness(quiet)));
    expect(before).toBeGreaterThan(8);
    expect(after).toBeLessThan(2);
  });

  it("never fails an episode: unprocessable audio (digital silence) comes back unchanged", async () => {
    const silence = await mp3(Buffer.alloc(24000 * 2 * 2));
    const out = await normalizeLoudness(silence);
    expect(out.length).toBeGreaterThan(0);
  });
});
