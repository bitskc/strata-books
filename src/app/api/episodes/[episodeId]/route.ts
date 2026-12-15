import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { books, episodes, userProgress } from "../../../../../shared/schema";
import { parseMostQuotedPassages } from "@/lib/quotes";
import { getProfileFromSession } from "@/lib/user-profile";
import { canAccessEpisode } from "@/lib/episode-access";
import { shouldServeCommentary, COMMENTARY_DISCLAIMER } from "@/lib/commentary";

/** Build a tier-checked stream URL for a variant if the episode has that audio. */
function audioStreamUrl(
  episodeId: number,
  stored: string | null,
  variant: string
): string | null {
  if (!stored || stored.trim() === "") return null;
  return `/api/episodes/${episodeId}/audio?variant=${variant}`;
}

export async function GET(_req: NextRequest, props: { params: Promise<{ episodeId: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const episodeId = Number(params.episodeId);
  if (Number.isNaN(episodeId)) {
    return NextResponse.json({ error: "Invalid episodeId" }, { status: 400 });
  }

  const profile = await getProfileFromSession(session);
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }
  const profileId = profile.id;

  const [episode] = await db
    .select({
      id: episodes.id,
      bookId: episodes.bookId,
      title: episodes.title,
      episodeNumber: episodes.episodeNumber,
      chapterRef: episodes.chapterRef,
      durationSeconds: episodes.durationSeconds,
      durationNarrationSecs: episodes.durationNarrationSecs,
      durationCommentarySecs: episodes.durationCommentarySecs,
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
      transcriptCues: episodes.transcriptCues,
      commentary: episodes.commentary,
      commentaryStatus: episodes.commentaryStatus,
      status: episodes.status,
      sceneMood: episodes.sceneMood,
      mustRead: episodes.mustRead,
      mostQuotedPassages: episodes.mostQuotedPassages,
      imageUrl: episodes.imageUrl,
      bookTitle: books.title,
      bookAuthor: books.author,
      bookCoverImageUrl: books.coverImageUrl,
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
  // Entitlement read from the DB tier, not the (30-day) JWT.
  if (!canAccessEpisode(episodeIndex, profile.tier)) {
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
        eq(userProgress.userId, profileId),
        eq(userProgress.episodeId, episodeId)
      )
    )
    .limit(1);

  const previousEpisode = episodeIndex > 0 ? bookEpisodes[episodeIndex - 1] : null;
  const nextEpisode =
    episodeIndex >= 0 && episodeIndex < bookEpisodes.length - 1
      ? bookEpisodes[episodeIndex + 1]
      : null;

  // Only surface human-approved commentary; everything else reads as none.
  const commentaryApproved = shouldServeCommentary(
    episode.commentaryStatus,
    episode.commentary
  );

  return NextResponse.json({
    episode: {
      ...episode,
      commentary: commentaryApproved ? episode.commentary : null,
      commentaryDisclaimer: commentaryApproved ? COMMENTARY_DISCLAIMER : null,
      // Serve audio only through the tier-checked stream endpoint — never the
      // raw storage key/path.
      audioUrlFull: audioStreamUrl(episodeId, episode.audioUrlFull, "full"),
      audioUrlNarration: audioStreamUrl(episodeId, episode.audioUrlNarration, "narration"),
      audioUrlAtmosphere: audioStreamUrl(episodeId, episode.audioUrlAtmosphere, "atmosphere"),
      audioUrlStandard: audioStreamUrl(episodeId, episode.audioUrlStandard, "standard"),
      audioUrlEssentials: audioStreamUrl(episodeId, episode.audioUrlEssentials, "essentials"),
      audioUrlHighlights: audioStreamUrl(episodeId, episode.audioUrlHighlights, "highlights"),
      mostQuotedPassages: parseMostQuotedPassages(episode.mostQuotedPassages),
    },
    progress: progress ?? null,
    navigation: {
      previousEpisodeId: previousEpisode?.id ?? null,
      nextEpisodeId: nextEpisode?.id ?? null,
    },
    tier: profile.tier,
  });
}