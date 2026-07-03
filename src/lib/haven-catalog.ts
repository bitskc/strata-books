/**
 * Public catalog contract consumed by Haven's "Audiobooks — brought to you by
 * Strata" section (Haven issue #217).
 *
 * Design constraints (review §4):
 * - Plain HTTPS JSON + MP3 streams, no SDK, no cookies, CORS-friendly.
 * - The free/paid boundary is enforced SERVER-SIDE by the audio stream
 *   endpoint — this catalog only advertises URLs and an isFree flag.
 * - Stable episode IDs double as chapter IDs shared between audio and text, so
 *   Haven can key its stores and line up read-along.
 *
 * The contract is versioned and additive; only public, non-Pro fields appear.
 */

import { FREE_PREVIEW_COUNT } from "@/lib/episode-access";

export const HAVEN_CATALOG_VERSION = "1";

/** Permissive CORS for the public catalog (safe: no cookies, read-only). */
export const HAVEN_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
};

export interface CatalogBookSummary {
  slug: string;
  title: string;
  author: string;
  description: string | null;
  coverImageUrl: string | null;
  episodeCount: number;
  totalDurationSeconds: number;
}

export interface CatalogEpisode {
  /** Stable id — also the chapter id shared with the text edition. */
  id: number;
  chapterId: number;
  slug: string;
  episodeNumber: number;
  title: string;
  durationSeconds: number | null;
  imageUrl: string | null;
  publishedAt: string | null;
  /** Absolute, tier-checked stream URL. Free episodes play unauthenticated;
   *  Pro episodes return 401 here — deep-link to `upgradeUrl` for those. */
  audioUrl: string;
  isFree: boolean;
}

export interface CatalogBookDetail extends CatalogBookSummary {
  version: string;
  hasText: boolean;
  textUrl: string;
  upgradeUrl: string;
  episodes: CatalogEpisode[];
}

export interface CatalogTextChapter {
  chapterId: number;
  episodeNumber: number;
  title: string;
  text: string;
}

type EpisodeRow = {
  id: number;
  slug: string;
  episodeNumber: number;
  title: string;
  durationSeconds: number | null;
  imageUrl: string | null;
  publishedAt: Date | null;
  status: string;
  audioUrlFull: string | null;
  audioUrlNarration: string | null;
};

/** A published, playable episode: ready/text_ready with a publish date in the past. */
export function isPublished(ep: { status: string; publishedAt: Date | null }, now: Date): boolean {
  return (
    (ep.status === "ready" || ep.status === "text_ready") &&
    ep.publishedAt != null &&
    new Date(ep.publishedAt) <= now
  );
}

function absAudioUrl(origin: string, episodeId: number, ep: EpisodeRow): string {
  const variant = ep.audioUrlFull ? "full" : "narration";
  return `${origin}/api/episodes/${episodeId}/audio?variant=${variant}`;
}

/**
 * Shape a book's episodes for the catalog. `allEpisodes` must be ALL episodes
 * of the book ordered by episodeNumber, so the free-preview index matches what
 * the stream endpoint enforces; only published ones are returned.
 */
export function shapeEpisodes(
  allEpisodes: EpisodeRow[],
  origin: string,
  now: Date
): CatalogEpisode[] {
  return allEpisodes
    .map((ep, index) => ({ ep, index }))
    .filter(({ ep }) => isPublished(ep, now) && (ep.audioUrlFull || ep.audioUrlNarration))
    .map(({ ep, index }) => ({
      id: ep.id,
      chapterId: ep.id,
      slug: ep.slug,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      durationSeconds: ep.durationSeconds,
      imageUrl: ep.imageUrl,
      publishedAt: ep.publishedAt ? new Date(ep.publishedAt).toISOString() : null,
      audioUrl: absAudioUrl(origin, ep.id, ep),
      isFree: index < FREE_PREVIEW_COUNT,
    }));
}

export function shapeSummary(
  book: { slug: string; title: string; author: string; description: string | null; coverImageUrl: string | null },
  episodes: CatalogEpisode[]
): CatalogBookSummary {
  return {
    slug: book.slug,
    title: book.title,
    author: book.author,
    description: book.description,
    coverImageUrl: book.coverImageUrl,
    episodeCount: episodes.length,
    totalDurationSeconds: episodes.reduce((s, e) => s + (e.durationSeconds ?? 0), 0),
  };
}
