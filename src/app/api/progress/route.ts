import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";
import { episodes, userProgress, users } from "../../../../shared/schema";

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

  const clampedPositionSeconds = Math.max(0, positionSeconds);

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
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [currentUser] = await db
    .select({ streakDays: users.streakDays, lastActiveDate: users.lastActiveDate })
    .from(users)
    .where(eq(users.id, profile.id))
    .limit(1);

  let newStreak = 1;
  if (currentUser?.lastActiveDate) {
    const last = currentUser.lastActiveDate;
    const lastDay = new Date(last.getFullYear(), last.getMonth(), last.getDate());
    const diffDays = Math.round((today.getTime() - lastDay.getTime()) / 86_400_000);

    if (diffDays === 0) {
      newStreak = Math.max(currentUser.streakDays, 1);
    } else if (diffDays === 1) {
      newStreak = (currentUser.streakDays || 0) + 1;
    }
    // diffDays > 1: reset to 1 (already set)
  }

  await db
    .update(users)
    .set({ streakDays: newStreak, lastActiveDate: now })
    .where(eq(users.id, profile.id));

  return NextResponse.json({ success: true });
}