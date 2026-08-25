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
import fs from "fs";
import os from "os";
import path from "path";
import { uploadVideoBuffer } from "@/lib/storage";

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
    // M13: Handle words longer than maxCharsPerLine by splitting them
    if (word.length > maxCharsPerLine) {
      if (currentLine) { lines.push(currentLine); currentLine = ""; }
      for (let i = 0; i < word.length; i += maxCharsPerLine) {
        lines.push(word.slice(i, i + maxCharsPerLine));
      }
      continue;
    }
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
    .replace(/%/g, "%%")
    .replace(/\n/g, " ")          // H4: strip newlines that break filter syntax
    .replace(/\r/g, "")
    .replace(/\t/g, " ")
    .replace(/;/g, "\\;");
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

  try {
    const wrappedQuote = wrapText(input.overlayText.slice(0, 200), 30);
    const escapedQuote = escapeDrawtext(wrappedQuote);
    const escapedAttribution = escapeDrawtext(
      `— ${input.bookTitle}, ${input.author}`
    );

    await new Promise<void>((resolve, reject) => {
      const cmd = ffmpeg()
        .input(input.backgroundImageUrl)
        .inputOptions(["-loop 1"])
        .input(input.audioUrl)
        .complexFilter([
          // Scale image to 1080x1920 (9:16), add slight Ken Burns zoom
          "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0005,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1500:s=1080x1920:fps=30[bg]",
          // Semi-transparent dark gradient overlay for text readability
          "color=c=black@0.5:s=1080x400:d=60[overlay_bg]",
          "[bg][overlay_bg]overlay=0:H-400:shortest=1[with_bar]",
          // Quote text
          `[with_bar]drawtext=text='${escapedQuote}':fontcolor=white:fontsize=42:x=(w-text_w)/2:y=h-350:line_spacing=12[with_quote]`,
          // Attribution
          `[with_quote]drawtext=text='${escapedAttribution}':fontcolor=#C9A84C:fontsize=28:x=(w-text_w)/2:y=h-120[final]`,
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
        .on("error", (err: Error) => reject(err));
      // M15: Kill ffmpeg if it takes longer than 10 minutes
      const killTimer = setTimeout(() => { try { cmd.kill("SIGKILL"); } catch {} reject(new Error("ffmpeg timed out after 10 minutes")); }, 10 * 60 * 1000);
      cmd.on("end", () => clearTimeout(killTimer)).on("error", () => clearTimeout(killTimer));
      cmd.run();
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
    try {
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
    } catch {
      // Non-fatal cleanup
    }
  }
}

// ---------------------------------------------------------------------------
// YouTube episode video (16:9 landscape, full episode duration)
// ---------------------------------------------------------------------------

export interface EpisodeYouTubeVideoInput {
  /** Full audio URL for the episode */
  audioUrl: string;
  /** Episode image URL (or null to fall back to book cover) */
  imageUrl: string | null;
  /** Book cover image URL (fallback) */
  coverImageUrl: string | null;
  bookTitle: string;
  author: string;
  episodeTitle: string;
  episodeNumber: number;
  bookId: number;
  episodeId: number;
}

/**
 * Generate a landscape 16:9 YouTube-ready video for a single episode.
 * Combines the episode audio with its image (or book cover) as a static background.
 * Adds a title overlay at the start.
 *
 * Returns the public URL of the uploaded .mp4 file.
 */
export async function generateEpisodeYouTubeVideo(
  input: EpisodeYouTubeVideoInput
): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "strata-yt-ep-"));
  const outputPath = path.join(tmpDir, `yt-ep${input.episodeNumber}.mp4`);

  const imageSource = input.imageUrl ?? input.coverImageUrl;
  if (!imageSource) throw new Error("No image available for video generation");

  const escapedTitle = escapeDrawtext(`${input.episodeTitle}`);
  const escapedSub = escapeDrawtext(`${input.bookTitle} — ${input.author}`);

  try {
    await new Promise<void>((resolve, reject) => {
      const cmd = ffmpeg()
        .input(imageSource)
        .inputOptions(["-loop 1"])
        .input(input.audioUrl)
        .complexFilter([
          // Scale image to 1920×1080 (16:9), crop to fill
          "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080[bg]",
          // Dark gradient bar at bottom for title text
          "color=c=black@0.65:s=1920x160:d=60[title_bar]",
          "[bg][title_bar]overlay=0:H-160:shortest=1[with_bar]",
          // Episode title
          `[with_bar]drawtext=text='${escapedTitle}':fontcolor=white:fontsize=52:x=(w-text_w)/2:y=h-130:line_spacing=10[with_title]`,
          // Book + author subtitle
          `[with_title]drawtext=text='${escapedSub}':fontcolor=#C9A84C:fontsize=30:x=(w-text_w)/2:y=h-60[final]`,
        ])
        .outputOptions([
          "-map [final]",
          "-map 1:a",
          "-c:v libx264",
          "-preset fast",
          "-crf 22",
          "-c:a aac",
          "-b:a 192k",
          "-shortest",
          "-pix_fmt yuv420p",
          "-movflags +faststart",
        ])
        .output(outputPath)
        .on("end", () => resolve())
        .on("error", (err: Error) => reject(err));
      const killTimer = setTimeout(() => { try { cmd.kill("SIGKILL"); } catch {} reject(new Error("ffmpeg timed out after 30 minutes")); }, 30 * 60 * 1000);
      cmd.on("end", () => clearTimeout(killTimer)).on("error", () => clearTimeout(killTimer));
      cmd.run();
    });

    const videoBuffer = fs.readFileSync(outputPath);
    const videoUrl = await uploadVideoBuffer(
      videoBuffer,
      input.bookId,
      input.episodeId,
      `yt-ep${input.episodeNumber}.mp4`
    );
    return videoUrl;
  } finally {
    try { await fs.promises.rm(tmpDir, { recursive: true, force: true }); } catch { /* non-fatal */ }
  }
}

// ---------------------------------------------------------------------------
// Whole-book YouTube video  (concatenate all episode audio + cover art)
// ---------------------------------------------------------------------------

export interface BookYouTubeVideoInput {
  /** Ordered list of audio URLs for each episode */
  episodeAudioUrls: Array<{ episodeNumber: number; title: string; audioUrl: string }>;
  coverImageUrl: string | null;
  bookTitle: string;
  author: string;
  bookId: number;
}

/**
 * Generate a full-length 16:9 YouTube video for a book by concatenating
 * all episode audio files and using the cover image (or a solid bg) as backdrop.
 *
 * Returns the public URL of the uploaded .mp4 file.
 */
export async function generateBookYouTubeVideo(
  input: BookYouTubeVideoInput
): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "strata-yt-book-"));
  const outputPath = path.join(tmpDir, `yt-book-${input.bookId}.mp4`);
  const concatListPath = path.join(tmpDir, "concat.txt");

  // H2: Download all audio files to tmp with timeout
  const localAudioPaths: string[] = [];
  for (const ep of input.episodeAudioUrls) {
    const localPath = path.join(tmpDir, `ep${ep.episodeNumber}.mp3`);
    const res = await fetch(ep.audioUrl, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`Failed to download audio for episode ${ep.episodeNumber}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(localPath, buf);
    localAudioPaths.push(localPath);
  }

  // Build ffmpeg concat list file
  const concatContent = localAudioPaths.map((p) => `file '${p}'`).join("\n");
  fs.writeFileSync(concatListPath, concatContent);

  // Concatenated audio → tmp mp3
  const concatAudioPath = path.join(tmpDir, "combined.mp3");
  await new Promise<void>((resolve, reject) => {
    ffmpeg()
      .input(concatListPath)
      .inputOptions(["-f concat", "-safe 0"])
      .outputOptions(["-c copy"])
      .output(concatAudioPath)
      .on("end", () => resolve())
      .on("error", (err: Error) => reject(err))
      .run();
  });

  const imageSource = input.coverImageUrl ?? null;
  const escapedTitle = escapeDrawtext(input.bookTitle);
  const escapedSub = escapeDrawtext(input.author);

  const videoFilters = imageSource ? [
    "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080[bg]",
    "color=c=black@0.65:s=1920x160:d=600[title_bar]",
    "[bg][title_bar]overlay=0:H-160:shortest=1[with_bar]",
    `[with_bar]drawtext=text='${escapedTitle}':fontcolor=white:fontsize=60:x=(w-text_w)/2:y=h-140[with_title]`,
    `[with_title]drawtext=text='${escapedSub}':fontcolor=#C9A84C:fontsize=36:x=(w-text_w)/2:y=h-70[final]`,
  ] : [
    "color=c=#1a1a2e:s=1920x1080:d=600[bg]",
    `[bg]drawtext=text='${escapedTitle}':fontcolor=white:fontsize=64:x=(w-text_w)/2:y=(h-text_h)/2-40[with_title]`,
    `[with_title]drawtext=text='${escapedSub}':fontcolor=#C9A84C:fontsize=40:x=(w-text_w)/2:y=(h-text_h)/2+40[final]`,
  ];

  const outputOptions = [
    "-map [final]",
    "-map 1:a",
    "-c:v libx264",
    "-preset fast",
    "-crf 22",
    "-c:a aac",
    "-b:a 192k",
    "-shortest",
    "-pix_fmt yuv420p",
    "-movflags +faststart",
  ];

  try {
    await new Promise<void>((resolve, reject) => {
      const cmd = ffmpeg();
      if (imageSource) {
        cmd.input(imageSource).inputOptions(["-loop 1"]);
      }
      cmd
        .input(concatAudioPath)
        .complexFilter(videoFilters)
        .outputOptions(outputOptions)
        .output(outputPath)
        .on("end", () => resolve())
        .on("error", (err: Error) => reject(err));
      const killTimer = setTimeout(() => { try { cmd.kill("SIGKILL"); } catch {} reject(new Error("ffmpeg timed out after 4 hours")); }, 4 * 60 * 60 * 1000);
      cmd.on("end", () => clearTimeout(killTimer)).on("error", () => clearTimeout(killTimer));
      cmd.run();
    });

    const videoBuffer = fs.readFileSync(outputPath);
    const videoUrl = await uploadVideoBuffer(
      videoBuffer,
      input.bookId,
      0, // book-level, no specific episode
      `yt-book-${input.bookId}.mp4`
    );
    return videoUrl;
  } finally {
    try { await fs.promises.rm(tmpDir, { recursive: true, force: true }); } catch { /* non-fatal */ }
  }
}
