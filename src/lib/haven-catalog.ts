/**
 * Haven integration — public catalog contract + shaping.
 *
 * This is the single source of truth for the JSON shape Strata exposes to the
 * Haven app at `/api/haven/catalog` (collection summary) and
 * `/api/haven/catalog/[slug]` (one work with episodes). The contract is
 * versioned and additive — only public, non-Pro fields are exposed.
 *
 * The catalog merges live data (books/episodes that the pipeline has produced,
 * carrying public Supabase Storage audio URLs) with the curated seed metadata in
 * `src/lib/seed/early-church.ts`. A work with no ready audio yet is surfaced with
 * status "coming_soon"; once the pipeline produces episodes it flips to "ready"
 * automatically — no contract change.
 */

import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, episodes } from "@shared/schema";
import {
  EARLY_CHURCH_COLLECTION,
  EARLY_CHURCH_WORKS,
  EARLY_CHURCH_WORKS_BY_SLUG,
} from "@/lib/seed/early-church";

export const HAVEN_CATALOG_VERSION = "1";

export type WorkStatus = "ready" | "coming_soon";

export interface HavenCatalogEpisode {
  slug: string;
  episodeNumber: number;
  title: string;
  audioUrl: string | null;
  durationSeconds: number | null;
  transcript?: string | null;
}

export interface HavenCatalogWorkSummary {
  slug: string;
  title: string;
  author: string;
  era: string;
  description: string;
  coverImageUrl: string | null;
  status: WorkStatus;
  totalEpisodes: number;
  totalDurationSeconds: number;
}

export interface HavenCatalogWorkDetail extends HavenCatalogWorkSummary {
  version: string;
  episodes: HavenCatalogEpisode[];
}

/** Ready episodes for a collection book = those with a playable full-mix URL. */
function isReady(ep: { audioUrlFull: string | null }): boolean {
  return Boolean(ep.audioUrlFull);
}

/**
 * Build the collection summary. Starts from the curated seed list (so the
 * catalog is meaningful before any audio exists) and overlays live DB stats.
 */
export async function buildCatalogSummary(): Promise<HavenCatalogWorkSummary[]> {
  const liveBySlug = await loadLiveCollection();

  return EARLY_CHURCH_WORKS.map((seed) => {
    const live = liveBySlug.get(seed.slug);
    const readyEpisodes = live?.episodes.filter(isReady) ?? [];
    return {
      slug: seed.slug,
      title: live?.book.title ?? seed.title,
      author: live?.book.author ?? seed.author,
      era: seed.era,
      description: live?.book.description ?? seed.description,
      coverImageUrl: live?.book.coverImageUrl ?? seed.coverImageUrl ?? null,
      status: readyEpisodes.length > 0 ? "ready" : "coming_soon",
      totalEpisodes: readyEpisodes.length,
      totalDurationSeconds: readyEpisodes.reduce(
        (sum, e) => sum + (e.durationSeconds ?? 0),
        0
      ),
    };
  });
}

/** Build one work's detail (episodes included). Returns null if unknown slug. */
export async function buildWorkDetail(
  slug: string
): Promise<HavenCatalogWorkDetail | null> {
  const seed = EARLY_CHURCH_WORKS_BY_SLUG[slug];
  if (!seed) return null;

  const live = (await loadLiveCollection()).get(slug);
  const readyEpisodes = (live?.episodes ?? [])
    .filter(isReady)
    .sort((a, b) => a.episodeNumber - b.episodeNumber);

  return {
    version: HAVEN_CATALOG_VERSION,
    slug: seed.slug,
    title: live?.book.title ?? seed.title,
    author: live?.book.author ?? seed.author,
    era: seed.era,
    description: live?.book.description ?? seed.description,
    coverImageUrl: live?.book.coverImageUrl ?? seed.coverImageUrl ?? null,
    status: readyEpisodes.length > 0 ? "ready" : "coming_soon",
    totalEpisodes: readyEpisodes.length,
    totalDurationSeconds: readyEpisodes.reduce(
      (sum, e) => sum + (e.durationSeconds ?? 0),
      0
    ),
    episodes: readyEpisodes.map((ep) => ({
      slug: ep.slug,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      audioUrl: ep.audioUrlFull,
      durationSeconds: ep.durationSeconds,
      transcript: ep.transcript,
    })),
  };
}

interface LiveWork {
  book: {
    slug: string;
    title: string;
    author: string;
    description: string | null;
    coverImageUrl: string | null;
  };
  episodes: Array<{
    slug: string;
    episodeNumber: number;
    title: string;
    audioUrlFull: string | null;
    durationSeconds: number | null;
    transcript: string | null;
  }>;
}

/**
 * Load all early-church books + their ready episodes from the DB, keyed by slug.
 * Resilient by design: if the DB is unreachable or empty (e.g. before deploy),
 * returns an empty map so the catalog still renders from seed metadata.
 */
async function loadLiveCollection(): Promise<Map<string, LiveWork>> {
  const result = new Map<string, LiveWork>();
  try {
    const bookRows = await db
      .select({
        id: books.id,
        slug: books.slug,
        title: books.title,
        author: books.author,
        description: books.description,
        coverImageUrl: books.coverImageUrl,
      })
      .from(books)
      .where(eq(books.collection, EARLY_CHURCH_COLLECTION));

    if (bookRows.length === 0) return result;

    for (const book of bookRows) {
      const epRows = await db
        .select({
          slug: episodes.slug,
          episodeNumber: episodes.episodeNumber,
          title: episodes.title,
          audioUrlFull: episodes.audioUrlFull,
          durationSeconds: episodes.durationSeconds,
          transcript: episodes.transcript,
        })
        .from(episodes)
        .where(
          and(eq(episodes.bookId, book.id), isNotNull(episodes.audioUrlFull))
        )
        .orderBy(asc(episodes.episodeNumber));

      result.set(book.slug, { book, episodes: epRows });
    }
  } catch (err) {
    // Pre-deploy / DB-less environments: fall back to seed-only catalog.
    console.warn("[haven-catalog] DB unavailable, serving seed catalog:", err);
    return new Map();
  }
  return result;
}

/** CORS + CDN cache headers shared by the public catalog routes. */
export function havenCatalogHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400",
  };
}
