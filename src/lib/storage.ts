/**
 * Supabase Storage helper for audio assets.
 *
 * Bucket name: "audio"  (create this in the Supabase dashboard with public access)
 * Object key pattern: book-{bookId}/episode-{episodeId}/{filename}
 *
 * Returns the public URL for the uploaded file.
 */

import { createClient } from "@supabase/supabase-js";

function getStorageClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for storage uploads"
    );
  }
  return createClient(url, key);
}

const BUCKET = "audio";
const IMAGES_BUCKET = "images";
const VIDEO_BUCKET = "video";

/**
 * Upload a Buffer as an MP3 to Supabase Storage.
 * Returns the public URL of the stored object.
 */
export async function uploadAudioBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const supabase = getStorageClient();
  const storagePath = `book-${bookId}/episode-${episodeId}/${filename}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, buffer, {
      contentType: "audio/mpeg",
      upsert: true,
    });

  if (error) {
    throw new Error(`Supabase Storage upload failed (${storagePath}): ${error.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);

  return publicUrl;
}

/**
 * Upload an image Buffer to Supabase Storage.
 * Returns the public URL of the stored image.
 */
export async function uploadImageBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string,
  contentType: string = "image/png"
): Promise<string> {
  const supabase = getStorageClient();
  const storagePath = `book-${bookId}/episode-${episodeId}/${filename}`;

  const { error } = await supabase.storage
    .from(IMAGES_BUCKET)
    .upload(storagePath, buffer, {
      contentType,
      upsert: true,
    });

  if (error) {
    throw new Error(`Image upload failed (${storagePath}): ${error.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(IMAGES_BUCKET).getPublicUrl(storagePath);

  return publicUrl;
}

/**
 * Upload a video Buffer to Supabase Storage.
 * Returns the public URL of the stored video.
 */
export async function uploadVideoBuffer(
  buffer: Buffer,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const supabase = getStorageClient();
  const storagePath = `book-${bookId}/episode-${episodeId}/${filename}`;

  const { error } = await supabase.storage
    .from(VIDEO_BUCKET)
    .upload(storagePath, buffer, {
      contentType: "video/mp4",
      upsert: true,
    });

  if (error) {
    throw new Error(`Video upload failed (${storagePath}): ${error.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(VIDEO_BUCKET).getPublicUrl(storagePath);

  return publicUrl;
}

/**
 * Upload a local file (by absolute path) to Supabase Storage.
 * Deletes the local file after a successful upload.
 * Returns the public URL.
 */
export async function uploadAudioFile(
  absoluteFilePath: string,
  bookId: number,
  episodeId: number,
  filename: string
): Promise<string> {
  const { readFileSync, unlinkSync } = await import("fs");
  const buffer = readFileSync(absoluteFilePath);
  const url = await uploadAudioBuffer(buffer, bookId, episodeId, filename);
  try {
    unlinkSync(absoluteFilePath);
  } catch {
    // Non-fatal — temp file cleanup best-effort
  }
  return url;
}
