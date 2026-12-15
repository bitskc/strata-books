/**
 * GET /api/podcast/chapters/[episodeId]
 *
 * Returns a Podcast 2.0 (podcastindex.org) chapters JSON document.
 * Referenced in RSS feed via <podcast:chapters type="application/json+chapters" url="..."/>.
 *
 * Public for free-preview episodes; Pro episodes need a session or a private
 * feed key (`?key=`), since podcast apps cannot send cookies.
 *
 * Spec: https://github.com/Podcastindex-org/podcast-namespace/blob/main/chapters/jsonChapters.md
 */

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes, books } from "@shared/schema";
import { eq } from "drizzle-orm";
import { getEpisodePosition, isFreePreview } from "@/lib/episode-access";
import { authorizeEpisode } from "@/lib/episode-auth";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ episodeId: string }> }
) {
  const { episodeId } = await params;
  const id = parseInt(episodeId, 10);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid episode ID" }, { status: 400 });
  }

  const position = await getEpisodePosition(id);
  if (!position) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }
  const denied = await authorizeEpisode(req, position.episodeIndex);
  if (denied) return denied;

  const [ep] = await db
    .select()
    .from(episodes)
    .where(eq(episodes.id, id))
    .limit(1);

  if (!ep) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  const [book] = await db
    .select({ title: books.title })
    .from(books)
    .where(eq(books.id, ep.bookId))
    .limit(1);

  // Build chapter list based on available segment durations.
  // Chapters are added in playback order; startTime is seconds from start of file.
  const chapters: Array<{ startTime: number; title: string; url?: string }> = [];

  let cursor = 0;

  // Intro (future — populated when intro audio is added)
  if (ep.durationIntroSecs) {
    chapters.push({ startTime: cursor, title: "Intro" });
    cursor += ep.durationIntroSecs;
  }

  // Narration segment
  chapters.push({ startTime: cursor, title: ep.title });
  if (ep.durationNarrationSecs) {
    cursor += ep.durationNarrationSecs;
  }

  // Commentary segment (only if we recorded its duration)
  if (ep.durationCommentarySecs) {
    chapters.push({ startTime: cursor, title: "Commentary" });
    cursor += ep.durationCommentarySecs;
  }

  // Outro (future — populated when outro audio is added)
  if (ep.durationOutroSecs) {
    chapters.push({ startTime: cursor, title: "Outro" });
  }

  const body = {
    version: "1.2.0",
    title: book ? `${book.title} — ${ep.title}` : ep.title,
    chapters,
  };

  return new NextResponse(JSON.stringify(body, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json+chapters; charset=utf-8",
      // Allow podcast apps and CDNs to cache chapter files
      "Cache-Control": isFreePreview(position.episodeIndex)
        ? "public, max-age=3600, stale-while-revalidate=86400"
        : "private, no-store",
    },
  });
}
