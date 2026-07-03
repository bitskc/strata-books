/**
 * Object-key helpers. Audio object keys look like:
 *   audio/book-{bookId}/episode-{episodeId}/{filename}
 *
 * The DB stores keys, but historical rows (and the committed dev samples)
 * stored a public path like "/audio/book-4/episode-1/full.mp3". Normalize
 * both to a bare key so the stream endpoint can resolve either.
 */

export function audioObjectKey(
  bookId: number,
  episodeId: number,
  filename: string
): string {
  return `audio/book-${bookId}/episode-${episodeId}/${filename}`;
}

/**
 * Normalize a stored audio reference to a storage key.
 * - "/audio/book-4/episode-1/full.mp3" -> "audio/book-4/episode-1/full.mp3"
 * - "audio/book-4/episode-1/full.mp3"  -> unchanged
 * Returns null for empty input or an absolute external URL (which the caller
 * should treat as already-playable and pass through unchanged).
 */
export function normalizeAudioKey(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const value = stored.trim();
  if (value === "") return null;
  if (/^https?:\/\//i.test(value)) return null; // external URL, not a key
  return value.replace(/^\/+/, "");
}

/** True if the stored value is an absolute external URL we should pass through. */
export function isExternalUrl(stored: string | null | undefined): boolean {
  return !!stored && /^https?:\/\//i.test(stored.trim());
}

export const AUDIO_VARIANTS = [
  "full",
  "narration",
  "atmosphere",
  "standard",
  "essentials",
  "highlights",
] as const;

export type AudioVariant = (typeof AUDIO_VARIANTS)[number];

export function isAudioVariant(v: string): v is AudioVariant {
  return (AUDIO_VARIANTS as readonly string[]).includes(v);
}
