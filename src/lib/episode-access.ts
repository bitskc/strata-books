import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { episodes } from "../../shared/schema";

/** Number of leading episodes of each book that are free to non-Pro users. */
export const FREE_PREVIEW_COUNT = 3;

export type Tier = "free" | "pro";

/**
 * Pure entitlement rule, unit-testable in isolation: the first
 * FREE_PREVIEW_COUNT episodes of a book are free; everything else needs Pro.
 */
export function canAccessEpisode(episodeIndex: number, tier: Tier | null): boolean {
  if (episodeIndex < FREE_PREVIEW_COUNT) return true;
  return tier === "pro";
}

export function isFreePreview(episodeIndex: number): boolean {
  return episodeIndex >= 0 && episodeIndex < FREE_PREVIEW_COUNT;
}

/**
 * Locate an episode and its 0-based position within its book (ordered by
 * episodeNumber). Returns null if the episode does not exist.
 */
export async function getEpisodePosition(
  episodeId: number
): Promise<{ bookId: number; episodeIndex: number } | null> {
  const [ep] = await db
    .select({ id: episodes.id, bookId: episodes.bookId })
    .from(episodes)
    .where(eq(episodes.id, episodeId))
    .limit(1);
  if (!ep) return null;

  const ordered = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(eq(episodes.bookId, ep.bookId))
    .orderBy(asc(episodes.episodeNumber));

  const episodeIndex = ordered.findIndex((row) => row.id === episodeId);
  if (episodeIndex === -1) return null;
  return { bookId: ep.bookId, episodeIndex };
}
