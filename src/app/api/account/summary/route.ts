import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { books, episodes, notes, userProgress, users } from "../../../../../shared/schema";
import { DEFAULT_PREFERRED_VOICE } from "@/lib/voice-options";
import { computeBadges } from "@/lib/streaks";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [profile] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      preferredVoice: users.preferredVoice,
      tier: users.tier,
      isAdmin: users.isAdmin,
      streakDays: users.streakDays,
      lastActiveDate: users.lastActiveDate,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const normalizedProfile = {
    ...profile,
    preferredVoice: profile.preferredVoice ?? DEFAULT_PREFERRED_VOICE,
  };

  const progressRows = await db
    .select({
      id: userProgress.id,
      bookId: userProgress.bookId,
      episodeId: userProgress.episodeId,
      completed: userProgress.completed,
      positionSeconds: userProgress.positionSeconds,
      updatedAt: userProgress.updatedAt,
    })
    .from(userProgress)
    .where(eq(userProgress.userId, profile.id));

  const noteRows = await db
    .select({ id: notes.id })
    .from(notes)
    .where(eq(notes.userId, profile.id));

  const [latestProgress] = await db
    .select({
      bookTitle: books.title,
      episodeTitle: episodes.title,
      episodeNumber: episodes.episodeNumber,
      updatedAt: userProgress.updatedAt,
      positionSeconds: userProgress.positionSeconds,
    })
    .from(userProgress)
    .innerJoin(books, eq(userProgress.bookId, books.id))
    .innerJoin(episodes, eq(userProgress.episodeId, episodes.id))
    .where(eq(userProgress.userId, profile.id))
    .orderBy(desc(userProgress.updatedAt))
    .limit(1);

  const allBooks = await db
    .select({ status: books.status })
    .from(books);

  const completedEpisodes = progressRows.filter((row) => row.completed).length;
  const inProgressEpisodes = progressRows.filter(
    (row) => !row.completed && row.positionSeconds > 0
  ).length;

  // --- Completion badges ---
  const hasListened = progressRows.some((row) => row.positionSeconds > 0);
  const noteCount = noteRows.length;

  const badges = computeBadges(hasListened, completedEpisodes, noteCount, profile.streakDays);

  return NextResponse.json({
    profile: normalizedProfile,
    stats: {
      libraryCount: allBooks.filter((book) => book.status === "ready").length,
      completedEpisodes,
      inProgressEpisodes,
      notesCount: noteCount,
      streakDays: profile.streakDays,
    },
    badges,
    listeningNow: latestProgress ?? null,
  });
}