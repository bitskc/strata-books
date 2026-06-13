/**
 * Local filesystem storage for audio/image/video assets.
 *
 * Files are written to /public/... and served statically by Next.js.
 * Object key pattern: /audio/book-{bookId}/episode-{episodeId}/{filename}
 */

import * as fs from "fs";
import * as path from "path";

const PUBLIC_DIR = path.join(process.cwd(), "public");

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export async function uploadAudioBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const relativePath = `/audio/book-${bookId}/episode-${episodeId}/${filename}`;
  const absolutePath = path.join(PUBLIC_DIR, relativePath);
  ensureDir(path.dirname(absolutePath));
  fs.writeFileSync(absolutePath, buffer);
  return relativePath;
}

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

export async function uploadAudioFile(
  absoluteFilePath: string,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const buffer = fs.readFileSync(absoluteFilePath);
  const url = await uploadAudioBuffer(buffer, bookId, episodeId, filename);
  try {
    fs.unlinkSync(absoluteFilePath);
  } catch {
    // Non-fatal — temp file cleanup is best-effort
  }
  return url;
}
