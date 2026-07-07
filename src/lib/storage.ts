/**
 * Asset storage entry points used by the pipeline.
 *
 * AUDIO and IMAGES now go through the storage driver (src/lib/storage/) and
 * return a durable object KEY (e.g. "audio/book-4/episode-1/full.mp3") — NOT
 * a public path. Audio is served only via the tier-checked stream endpoint,
 * so the paywall holds and files survive redeploys/autoscale.
 *
 * Images are served via /api/images/[...key] (public, not paywalled) which
 * proxies through the storage driver — so images also survive redeploys and
 * work with R2/Supabase storage.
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

function imageObjectKey(bookId: number, episodeId: number, filename: string): string {
  return `images/book-${bookId}/episode-${episodeId}/${filename}`;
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

// ── Images (durable, public via /api/images/[...key]) ────────────────────────

export async function uploadImageBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string,
  contentType: string = "image/png"
): Promise<string> {
  const key = imageObjectKey(bookId, episodeId, filename);
  await getStorage().putObject(key, buffer, { contentType });
  // Return the API route URL so the UI can fetch it from any storage driver
  return `/api/images/${key}`;
}

// ── Video (still public/ — not yet durable) ──────────────────────────────────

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
