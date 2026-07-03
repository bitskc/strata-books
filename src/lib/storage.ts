/**
 * Asset storage entry points used by the pipeline.
 *
 * AUDIO now goes through the storage driver (src/lib/storage/) and returns a
 * durable object KEY (e.g. "audio/book-4/episode-1/full.mp3") — NOT a public
 * path. Audio is served only via the tier-checked stream endpoint, so the
 * paywall holds and files survive redeploys/autoscale.
 *
 * IMAGE/VIDEO still write to public/ for now (they are not paywalled). Making
 * cover art durable is tracked with the Tier 1 imagery work.
 */

import * as fs from "fs";
import * as path from "path";
import { getStorage, audioObjectKey } from "./storage/index";

const PUBLIC_DIR = path.join(process.cwd(), "public");

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

// ── Audio (durable, tier-checked) ────────────────────────────────────────────

/** Upload an audio buffer and return its storage object key. */
export async function uploadAudioBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const key = audioObjectKey(bookId, episodeId, filename);
  await getStorage().putObject(key, buffer, { contentType: "audio/mpeg" });
  return key;
}

/** Upload an audio file from disk (deletes the temp file after) and return its key. */
export async function uploadAudioFile(
  absoluteFilePath: string,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const buffer = fs.readFileSync(absoluteFilePath);
  const key = await uploadAudioBuffer(buffer, bookId, episodeId, filename);
  try {
    fs.unlinkSync(absoluteFilePath);
  } catch {
    // Non-fatal — temp file cleanup is best-effort
  }
  return key;
}

// ── Images / video (public, not paywalled) ───────────────────────────────────

export async function uploadImageBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string,
  _contentType: string = "image/png"
): Promise<string> {
  const relativePath = `/images/book-${bookId}/episode-${episodeId}/${filename}`;
  const absolutePath = path.join(PUBLIC_DIR, relativePath);
  ensureDir(path.dirname(absolutePath));
  fs.writeFileSync(absolutePath, buffer);
  return relativePath;
}

export async function uploadVideoBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const relativePath = `/video/book-${bookId}/episode-${episodeId}/${filename}`;
  const absolutePath = path.join(PUBLIC_DIR, relativePath);
  ensureDir(path.dirname(absolutePath));
  fs.writeFileSync(absolutePath, buffer);
  return relativePath;
}
