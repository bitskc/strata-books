import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { userProgress, users } from "../../../../shared/schema";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { bookId, episodeId, positionSeconds, completed = false } = body;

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

  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const [existing] = await db
    .select({ id: userProgress.id })
    .from(userProgress)
    .where(
      and(
        eq(userProgress.userId, profile.id),
        eq(userProgress.bookId, bookId),
        eq(userProgress.episodeId, episodeId)
      )
    )
    .limit(1);

  if (existing) {
    await db
      .update(userProgress)
      .set({
        positionSeconds,
        completed,
        updatedAt: new Date(),
      })
      .where(eq(userProgress.id, existing.id));
  } else {
    await db.insert(userProgress).values({
      userId: profile.id,
      bookId,
      episodeId,
      positionSeconds,
      completed,
      updatedAt: new Date(),
    });
  }

  return NextResponse.json({ success: true });
}