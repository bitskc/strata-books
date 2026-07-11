/**
 * Video short generation for TikTok / Reels / YouTube Shorts.
 *
 * Creates a ~30–60 second vertical video (9:16, 1080×1920) by compositing:
 *  - Background image (AI-generated scene artwork)
 *  - Text overlay (famous passage from the book)
 *  - Narrated audio clip (ElevenLabs TTS of the passage)
 *
 * Uses ffmpeg for compositing — no external video AI API required for v1.
 * A future version can swap in Google Veo / Runway for actual motion video.
 */

import ffmpeg from "fluent-ffmpeg";
import "./ffmpeg-paths"; // wires static ffmpeg/ffprobe binaries into fluent-ffmpeg
import fs from "fs";
import os from "os";
import path from "path";
import { uploadVideoBuffer } from "@/lib/storage";
import { materializeToTempFile } from "@/lib/storage/materialize";

export interface VideoShortInput {
  /** URL or local path to the background image (9:16 recommended) */
  backgroundImageUrl: string;
  /** URL or local path to the narration audio clip */
  audioUrl: string;
  /** Text to overlay on the video (typically a famous passage) */
  overlayText: string;
  /** Book title for the bottom attribution line */
  bookTitle: string;
  /** Author name */
  author: string;
  /** Episode number for identification */
  episodeNumber: number;
  bookId: number;
  episodeId: number;
}

/**
 * Word-wrap text for ffmpeg drawtext by inserting newlines.
 */
function wrapText(text: string, maxCharsPerLine: number): string {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    if (currentLine.length + word.length + 1 > maxCharsPerLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = currentLine ? `${currentLine} ${word}` : word;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines.join("\n");
}

/**
 * Escape text for use in ffmpeg drawtext filter.
 */
function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, "\\\\\\\\")
    .replace(/'/g, "\u2019")       // smart quote to avoid shell issues
    .replace(/"/g, "\u201C")
    .replace(/:/g, "\\:")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/%/g, "%%");
}

/**
 * Generate a vertical video short (9:16, 1080×1920) from a background image,
 * audio narration, and text overlay.
 *
 * Returns the public URL of the uploaded .mp4 file.
 */
export async function generateVideoShort(
  input: VideoShortInput
): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "strata-video-"));
  const outputPath = path.join(tmpDir, `short-ep${input.episodeNumber}.mp4`);

  const audio = await materializeToTempFile(input.audioUrl);

  try {
    const wrappedQuote = wrapText(input.overlayText.slice(0, 200), 30);
    const escapedQuote = escapeDrawtext(wrappedQuote);
    const escapedAttribution = escapeDrawtext(
      `— ${input.bookTitle}, ${input.author}`
    );

    await new Promise<void>((resolve, reject) => {
      ffmpeg()
        .input(input.backgroundImageUrl)
        .inputOptions(["-loop 1"])
        .input(audio.path)
        .complexFilter([
          // Scale image to 1080x1920 (9:16), add slight Ken Burns zoom
          "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0005,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1500:s=1080x1920:fps=30[bg]",
          // Semi-transparent dark gradient overlay for text readability
          "color=c=black@0.5:s=1080x400:d=60[overlay_bg]",
          "[bg][overlay_bg]overlay=0:H-400:shortest=1[with_bar]",
          // Quote text
          `[with_bar]drawtext=text='${escapedQuote}':fontcolor=white:fontsize=42:x=(w-text_w)/2:y=h-350:line_spacing=12[with_quote]`,
          // Attribution
          `[with_quote]drawtext=text='${escapedAttribution}':fontcolor=#D4933A:fontsize=28:x=(w-text_w)/2:y=h-120[final]`,
        ])
        .outputOptions([
          "-map [final]",
          "-map 1:a",
          "-c:v libx264",
          "-preset fast",
          "-crf 23",
          "-c:a aac",
          "-b:a 128k",
          "-shortest",
          "-pix_fmt yuv420p",
          "-movflags +faststart",
        ])
        .output(outputPath)
        .on("end", () => resolve())
        .on("error", (err: Error) => reject(err))
        .run();
    });

    const videoBuffer = fs.readFileSync(outputPath);
    const videoUrl = await uploadVideoBuffer(
      videoBuffer,
      input.bookId,
      input.episodeId,
      `short-ep${input.episodeNumber}.mp4`
    );

    return videoUrl;
  } finally {
    audio.cleanup();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Non-fatal cleanup
    }
  }
}
