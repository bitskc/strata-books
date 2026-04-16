import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";
import { episodes, userProgress, users } from "../../../../shared/schema";
import { calculateStreak } from "@/lib/streaks";

export async function POST(req: NextRequest) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const body = await req.json();
  const { bookId, episodeId, positionSeconds, completed = false, sleepPosition = null } = body;

  if (
    typeof bookId !== "number" ||
    typeof episodeId !== "number" ||
    typeof positionSeconds !== "number"
  ) {
    return NextResponse.json(
      { error: "bookId, episodeId, and positionSeconds are required" },
      { status: 400 }
    );
  }

  // Clamp to sane range: 0 to 7 days (longest conceivable audiobook)
  const MAX_POSITION = 86400 * 7;
  const clampedPositionSeconds = Math.max(0, Math.min(positionSeconds, MAX_POSITION));

  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  // Verify episode belongs to the specified book
  const [episode] = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.bookId, bookId)))
    .limit(1);

  if (!episode) {
    return NextResponse.json({ error: "Episode not found in this book" }, { status: 404 });
  }

  await db
    .insert(userProgress)
    .values({
      userId: profile.id,
      bookId,
      episodeId,
      positionSeconds: clampedPositionSeconds,
      completed,
      sleepPosition: typeof sleepPosition === "number" ? sleepPosition : null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [userProgress.userId, userProgress.bookId, userProgress.episodeId],
      set: {
        positionSeconds: clampedPositionSeconds,
        completed,
        ...(sleepPosition === null || typeof sleepPosition === "number"
          ? { sleepPosition }
          : {}),
        updatedAt: new Date(),
      },
    });

  // --- Reading streak update ---
  const now = new Date();

  const [currentUser] = await db
    .select({ streakDays: users.streakDays, lastActiveDate: users.lastActiveDate })
    .from(users)
    .where(eq(users.id, profile.id))
    .limit(1);

  const newStreak = calculateStreak(
    currentUser?.streakDays ?? 0,
    currentUser?.lastActiveDate ?? null,
    now,
  );

  await db
    .update(users)
    .set({ streakDays: newStreak, lastActiveDate: now })
    .where(eq(users.id, profile.id));

  return NextResponse.json({ success: true });
}