import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { books, episodes, userProgress, users } from "../../../../../shared/schema";
import { parseMostQuotedPassages } from "@/lib/quotes";

export async function GET(
  _req: NextRequest,
  { params }: { params: { episodeId: string } }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const episodeId = Number(params.episodeId);
  if (Number.isNaN(episodeId)) {
    return NextResponse.json({ error: "Invalid episodeId" }, { status: 400 });
  }

  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const [episode] = await db
    .select({
      id: episodes.id,
      bookId: episodes.bookId,
      title: episodes.title,
      episodeNumber: episodes.episodeNumber,
      chapterRef: episodes.chapterRef,
      durationSeconds: episodes.durationSeconds,
      audioUrlFull: episodes.audioUrlFull,
      audioUrlNarration: episodes.audioUrlNarration,
      audioUrlAtmosphere: episodes.audioUrlAtmosphere,
      audioUrlStandard: episodes.audioUrlStandard,
      audioUrlEssentials: episodes.audioUrlEssentials,
      audioUrlHighlights: episodes.audioUrlHighlights,
      transcript: episodes.transcript,
      transcriptStandard: episodes.transcriptStandard,
      transcriptEssentials: episodes.transcriptEssentials,
      transcriptHighlights: episodes.transcriptHighlights,
      commentary: episodes.commentary,
      status: episodes.status,
      sceneMood: episodes.sceneMood,
      mustRead: episodes.mustRead,
      mostQuotedPassages: episodes.mostQuotedPassages,
      bookTitle: books.title,
      bookAuthor: books.author,
    })
    .from(episodes)
    .innerJoin(books, eq(episodes.bookId, books.id))
    .where(eq(episodes.id, episodeId))
    .limit(1);

  if (!episode) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  const bookEpisodes = await db
    .select({ id: episodes.id, episodeNumber: episodes.episodeNumber })
    .from(episodes)
    .where(eq(episodes.bookId, episode.bookId))
    .orderBy(asc(episodes.episodeNumber));

  const episodeIndex = bookEpisodes.findIndex((row) => row.id === episodeId);
  if (episodeIndex === -1) {
    return NextResponse.json(
      { error: "Episode not found in book" },
      { status: 404 }
    );
  }
  const canAccess = session.tier === "pro" || episodeIndex < 3;

  if (!canAccess) {
    return NextResponse.json(
      { error: "This episode requires Pro", requiresUpgrade: true },
      { status: 403 }
    );
  }

  const [progress] = await db
    .select({
      positionSeconds: userProgress.positionSeconds,
      completed: userProgress.completed,
      sleepPosition: userProgress.sleepPosition,
      updatedAt: userProgress.updatedAt,
    })
    .from(userProgress)
    .where(
      and(
        eq(userProgress.userId, profile.id),
        eq(userProgress.episodeId, episodeId)
      )
    )
    .limit(1);

  const previousEpisode = episodeIndex > 0 ? bookEpisodes[episodeIndex - 1] : null;
  const nextEpisode =
    episodeIndex >= 0 && episodeIndex < bookEpisodes.length - 1
      ? bookEpisodes[episodeIndex + 1]
      : null;

  return NextResponse.json({
    episode: {
      ...episode,
      mostQuotedPassages: parseMostQuotedPassages(episode.mostQuotedPassages),
    },
    progress: progress ?? null,
    navigation: {
      previousEpisodeId: previousEpisode?.id ?? null,
      nextEpisodeId: nextEpisode?.id ?? null,
    },
    tier: session.tier,
  });
}